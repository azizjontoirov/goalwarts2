import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.mailer import send_email, smtp_configured
from app.core.security import create_access_token, hash_password
from app.domain.entities.user import UserRole
from app.infrastructure.database.models import UserModel
from app.infrastructure.database.session import get_db

router = APIRouter(prefix="/auth", tags=["Autentifikatsiya"])

_reset_attempts: dict[str, int] = {}
MAX_RESET_ATTEMPTS = 5
SUPPORTED_PROVIDERS = ("google", "facebook")


class AuthConfigResponseSchema(BaseModel):
    demo_mode: bool
    google_enabled: bool
    facebook_enabled: bool
    email_delivery: bool


class ForgotPasswordSchema(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)


class ForgotPasswordResponseSchema(BaseModel):
    message: str
    ticket: str
    delivery: str
    demo_code: str | None = None
    expires_in_minutes: int


class ResetPasswordSchema(BaseModel):
    ticket: str = Field(..., min_length=10)
    code: str = Field(..., pattern=r"^\d{6}$")
    new_password: str = Field(..., min_length=6, max_length=100)


class ResetPasswordResponseSchema(BaseModel):
    message: str
    username: str


def _provider_credentials(provider: str) -> tuple[str, str]:
    if provider == "google":
        return settings.GOOGLE_CLIENT_ID.strip(), settings.GOOGLE_CLIENT_SECRET.strip()
    if provider == "facebook":
        return settings.FACEBOOK_CLIENT_ID.strip(), settings.FACEBOOK_CLIENT_SECRET.strip()
    return "", ""


def _provider_enabled(provider: str) -> bool:
    client_id, client_secret = _provider_credentials(provider)
    return bool(client_id and client_secret)


def _oauth_redirect_uri(provider: str) -> str:
    base = settings.PUBLIC_BASE_URL.rstrip("/")
    return f"{base}{settings.API_V1_PREFIX}/auth/oauth/{provider}/callback"


def _compute_reset_challenge(code: str, hashed_password: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        f"{code}:{hashed_password}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def fetch_oauth_profile(provider: str, code: str, redirect_uri: str) -> dict[str, str]:
    """OAuth provider'dan foydalanuvchi emaili va ismini oladi."""
    client_id, client_secret = _provider_credentials(provider)
    with httpx.Client(timeout=10.0) as http:
        if provider == "google":
            token_res = http.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            token_res.raise_for_status()
            access_token = token_res.json().get("access_token")
            if not access_token:
                raise ValueError("Google access token olinmadi")

            info_res = http.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            info_res.raise_for_status()
            info = info_res.json()
            if not info.get("email_verified"):
                raise ValueError("Google email tasdiqlanmagan")
            return {"email": str(info.get("email") or ""), "name": str(info.get("name") or "")}

        if provider == "facebook":
            token_res = http.get(
                "https://graph.facebook.com/v19.0/oauth/access_token",
                params={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "code": code,
                },
            )
            token_res.raise_for_status()
            access_token = token_res.json().get("access_token")
            if not access_token:
                raise ValueError("Facebook access token olinmadi")

            info_res = http.get(
                "https://graph.facebook.com/me",
                params={"fields": "id,name,email", "access_token": access_token},
            )
            info_res.raise_for_status()
            info = info_res.json()
            return {
                "id": str(info.get("id") or ""),
                "email": str(info.get("email") or ""),
                "name": str(info.get("name") or ""),
            }

    raise ValueError("Noma'lum provayder")


def _generate_unique_username(db: Session, email: str) -> str:
    local_part = email.split("@", maxsplit=1)[0].lower()
    cleaned = re.sub(r"[^a-z0-9_]", "_", local_part).strip("_")
    if len(cleaned) < 3:
        cleaned = f"{cleaned or 'goal'}user"
    base = cleaned[:40]

    candidate = base
    suffix = 2
    while db.query(UserModel).filter(UserModel.username == candidate).first() is not None:
        tail = f"_{suffix}"
        candidate = f"{base[: 40 - len(tail)]}{tail}"
        suffix += 1
    return candidate


@router.get(
    "/config",
    response_model=AuthConfigResponseSchema,
    summary="Autentifikatsiya imkoniyatlari konfiguratsiyasini olish",
)
def get_auth_config():
    return AuthConfigResponseSchema(
        demo_mode=settings.DEBUG,
        google_enabled=_provider_enabled("google"),
        facebook_enabled=_provider_enabled("facebook"),
        email_delivery=smtp_configured(),
    )


@router.post(
    "/password/forgot",
    response_model=ForgotPasswordResponseSchema,
    summary="Parolni tiklash uchun tasdiqlash kodini yuborish",
)
def forgot_password(payload: ForgotPasswordSchema, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(UserModel).filter(func.lower(UserModel.email) == normalized_email).first()

    code = f"{secrets.randbelow(1_000_000):06d}"
    if user:
        challenge = _compute_reset_challenge(code, user.hashed_password)
    else:
        challenge = secrets.token_hex(32)

    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES)
    ticket = jwt.encode(
        {
            "purpose": "pwd_reset",
            "sub": normalized_email,
            "ch": challenge,
            "jti": secrets.token_hex(8),
            "exp": expire,
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    delivery = "email"
    demo_code: str | None = None

    if smtp_configured() and user:
        try:
            send_email(
                to=user.email,
                subject="GOALWARTS — Parolni tiklash kodi",
                body=(
                    f"Assalomu alaykum, {user.username}!\n\n"
                    f"Parolni tiklash uchun tasdiqlash kodingiz: {code}\n"
                    f"Kod {settings.PASSWORD_RESET_EXPIRE_MINUTES} daqiqa davomida amal qiladi."
                ),
            )
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Email yuborib bo'lmadi",
            ) from err
    elif not smtp_configured() and settings.DEBUG:
        delivery = "demo"
        if user:
            demo_code = code

    return ForgotPasswordResponseSchema(
        message="Agar bu email ro'yxatdan o'tgan bo'lsa, tasdiqlash kodi yuborildi",
        ticket=ticket,
        delivery=delivery,
        demo_code=demo_code,
        expires_in_minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES,
    )


@router.post(
    "/password/reset",
    response_model=ResetPasswordResponseSchema,
    summary="Tasdiqlash kodi orqali yangi parol o'rnatish",
)
def reset_password(payload: ResetPasswordSchema, db: Session = Depends(get_db)):
    try:
        decoded = jwt.decode(
            payload.ticket,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except jwt.PyJWTError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tiklash so'rovi yaroqsiz yoki muddati o'tgan",
        ) from err

    if decoded.get("purpose") != "pwd_reset" or "sub" not in decoded or "ch" not in decoded:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tiklash so'rovi yaroqsiz yoki muddati o'tgan",
        )

    jti = str(decoded.get("jti") or "")
    attempts = _reset_attempts.get(jti, 0)
    if attempts >= MAX_RESET_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Urinishlar soni oshib ketdi. Yangi kod so'rang",
        )

    normalized_email = str(decoded["sub"]).lower()
    user = db.query(UserModel).filter(func.lower(UserModel.email) == normalized_email).first()
    if not user:
        _reset_attempts[jti] = attempts + 1
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tasdiqlash kodi noto'g'ri",
        )

    expected = _compute_reset_challenge(payload.code, user.hashed_password)
    if not hmac.compare_digest(expected, str(decoded["ch"])):
        _reset_attempts[jti] = attempts + 1
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tasdiqlash kodi noto'g'ri",
        )

    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    _reset_attempts.pop(jti, None)

    return ResetPasswordResponseSchema(
        message="Parol muvaffaqiyatli yangilandi",
        username=user.username,
    )


@router.get(
    "/oauth/{provider}/start",
    summary="Google yoki Facebook OAuth kirishini boshlash",
)
def oauth_start(provider: str):
    if provider not in SUPPORTED_PROVIDERS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provayder topilmadi")

    if not _provider_enabled(provider):
        label = "Google" if provider == "google" else "Facebook"
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{label} orqali kirish hali sozlanmagan",
        )

    client_id, _ = _provider_credentials(provider)
    redirect_uri = _oauth_redirect_uri(provider)
    state = jwt.encode(
        {
            "purpose": "oauth_state",
            "provider": provider,
            "n": secrets.token_hex(8),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    if provider == "google":
        query = urlencode(
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "response_type": "code",
                "scope": "openid email profile",
                "state": state,
                "prompt": "select_account",
            }
        )
        auth_url = f"https://accounts.google.com/o/oauth2/v2/auth?{query}"
    else:
        query = urlencode(
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "state": state,
                "scope": "email,public_profile",
            }
        )
        auth_url = f"https://www.facebook.com/v19.0/dialog/oauth?{query}"

    return RedirectResponse(url=auth_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@router.get(
    "/oauth/{provider}/callback",
    summary="Google yoki Facebook OAuth callback",
)
def oauth_callback(
    provider: str,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    if provider not in SUPPORTED_PROVIDERS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provayder topilmadi")

    def _error_redirect(message: str) -> RedirectResponse:
        return RedirectResponse(
            url=f"/ui#oauth_error={quote(message)}",
            status_code=status.HTTP_303_SEE_OTHER,
        )

    if error or not code:
        return _error_redirect("Kirish bekor qilindi")

    if not state:
        return _error_redirect("Kirish so'rovi yaroqsiz")

    try:
        decoded_state = jwt.decode(
            state,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except jwt.PyJWTError:
        return _error_redirect("Kirish so'rovi yaroqsiz")

    if decoded_state.get("purpose") != "oauth_state" or decoded_state.get("provider") != provider:
        return _error_redirect("Kirish so'rovi yaroqsiz")

    label = "Google" if provider == "google" else "Facebook"
    try:
        profile = fetch_oauth_profile(provider, code, _oauth_redirect_uri(provider))
    except Exception:
        return _error_redirect(f"{label} bilan bog'lanib bo'lmadi")

    email = str(profile.get("email") or "").strip().lower()
    fb_id = re.sub(r"[^0-9a-zA-Z_]", "", str(profile.get("id") or ""))
    if not email and provider == "facebook" and fb_id:
        email = f"fb_{fb_id}@fb.goalwarts.uz"
    if not email:
        return _error_redirect("Akkauntda email topilmadi")

    user = db.query(UserModel).filter(func.lower(UserModel.email) == email).first()
    if not user:
        preferred_seed = str(profile.get("name") or "") if email.endswith("@fb.goalwarts.uz") else email
        user = UserModel(
            username=_generate_unique_username(db, preferred_seed or email),
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            role=UserRole.VIEWER.value,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    access_token = create_access_token(data={"sub": user.username, "role": user.role})
    return RedirectResponse(
        url=f"/ui#oauth_token={access_token}",
        status_code=status.HTTP_303_SEE_OTHER,
    )
