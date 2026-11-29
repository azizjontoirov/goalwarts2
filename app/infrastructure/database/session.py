from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def ensure_sqlite_schema(target_engine=engine) -> None:
    """Mavjud SQLite bazasida yangi ustunlar (masalan, is_starter) borligini kafolatlaydi."""
    inspector = inspect(target_engine)
    if "players" in inspector.get_table_names():
        col_names = {col["name"] for col in inspector.get_columns("players")}
        if "is_starter" not in col_names:
            with target_engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE players ADD COLUMN is_starter BOOLEAN NOT NULL DEFAULT 1")
                )


def get_db():
    """Har bir so'rov uchun DB sessiyasini ochadi; xatolik bo'lsa rollback qiladi."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()