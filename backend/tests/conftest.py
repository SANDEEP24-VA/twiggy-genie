"""Pytest fixtures for M1 dataset validation and database seeding tests."""

import os
from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from backend.app.database.session import Base, build_engine, get_session_factory
from backend.app.models import Dish, DishAllergen, Restaurant  # noqa: F401
from backend.app.services.dataset_seeder import seed_catalog

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="session")
def data_dir() -> Path:
    return REPO_ROOT


@pytest.fixture()
def db_session(tmp_path: Path) -> Session:
    """Provide an isolated database session (uses DATABASE_URL if set, else temp SQLite)."""
    url = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'test_m1.db'}"
    engine = build_engine(url)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(engine)
    with session_factory() as session:
        yield session
    engine.dispose()


@pytest.fixture()
def seeded_db(db_session: Session, data_dir: Path) -> Session:
    """Return a database session seeded with the official Twiggy Genie dataset."""
    seed_catalog(db_session, data_dir)
    return db_session
