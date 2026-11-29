from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import require_roles
from app.domain.entities.user import User, UserRole
from app.infrastructure.database.models import UserModel
from app.infrastructure.database.session import get_db

router = APIRouter(prefix="/users", tags=["Foydalanuvchilar"])


class AdminUserResponseSchema(BaseModel):
    id: int
    username: str
    email: str
    role: UserRole


class UpdateUserRoleSchema(BaseModel):
    role: UserRole


@router.get(
    "/",
    response_model=list[AdminUserResponseSchema],
    summary="Barcha foydalanuvchilar ro'yxatini olish (faqat Admin)",
)
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
):
    rows = db.query(UserModel).order_by(UserModel.id).all()
    return [
        AdminUserResponseSchema(
            id=row.id,
            username=row.username,
            email=row.email,
            role=UserRole(row.role),
        )
        for row in rows
    ]


@router.patch(
    "/{user_id}/role",
    response_model=AdminUserResponseSchema,
    summary="Foydalanuvchi rolini o'zgartirish (faqat Admin)",
)
def update_user_role(
    user_id: int,
    payload: UpdateUserRoleSchema,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    db_user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi")

    if db_user.id == current_user.id and payload.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O'zingizni admin rolidan tushira olmaysiz",
        )

    db_user.role = payload.role.value
    db.commit()
    db.refresh(db_user)
    return AdminUserResponseSchema(
        id=db_user.id,
        username=db_user.username,
        email=db_user.email,
        role=UserRole(db_user.role),
    )
