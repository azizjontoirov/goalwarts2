import smtplib
from email.message import EmailMessage

from app.core.config import settings


def smtp_configured() -> bool:
    """SMTP server sozlanganligini tekshiradi."""
    return bool(settings.SMTP_HOST)


def send_email(to: str, subject: str, body: str) -> None:
    """SMTP orqali oddiy matnli email yuboradi."""
    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        if settings.SMTP_USE_TLS:
            server.starttls()
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
