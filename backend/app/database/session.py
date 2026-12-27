"""SQLAlchemy engine, declarative base, and session management."""

from collections.abc import Generator
from functools import lru_cache
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.app.database.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


def build_engine(database_url: str | None = None) -> Engine:
    """Create a SQLAlchemy engine from explicit URL or environment settings."""
    url = database_url or get_settings().database_url
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set DATABASE_URL in .env or environment."
        )
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, pool_pre_ping=True, connect_args=connect_args)


@lru_cache
def get_default_engine() -> Engine:
    """Return a cached singleton SQLAlchemy engine for application requests."""
    return build_engine()


def get_session_factory(engine: Engine | None = None) -> sessionmaker[Session]:
    """Return a configured sessionmaker bound to the target engine."""
    target_engine = engine or get_default_engine()
    return sessionmaker(bind=target_engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped database session."""
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
