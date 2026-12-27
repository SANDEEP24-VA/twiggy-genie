"""Idempotent dataset seeding service for PostgreSQL (M1)."""

from __future__ import annotations

from pathlib import Path
from sqlalchemy.orm import Session

from backend.app.repositories.catalog_repo import CatalogRepository
from backend.app.services.dataset_validator import load_json


def seed_catalog(db: Session, data_dir: Path) -> dict[str, int]:
    """Seed all 120 restaurants and 3,000 dishes idempotently, preserving original IDs."""
    restaurants = load_json(data_dir / "restaurants.json")
    dishes = load_json(data_dir / "dishes.json")

    repo = CatalogRepository(db)
    for row in restaurants:
        repo.upsert_restaurant(row)
    db.flush()

    for row in dishes:
        repo.upsert_dish(row)
    db.commit()

    return {
        "restaurants_total": repo.count_restaurants(),
        "dishes_total": repo.count_dishes(),
    }
