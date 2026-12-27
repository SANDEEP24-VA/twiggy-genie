"""M1 automated tests for dataset integrity, parity, and idempotent seeding."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.database.config import get_settings
from backend.app.database.session import get_session_factory
from backend.app.main import app
from backend.app.models.catalog import Dish, DishAllergen, Restaurant
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.dataset_validator import (
    compare_json_and_csv,
    load_json,
    validate_all_datasets,
)

MALICIOUS_RESTAURANT_IDS = {"R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"}
CLOSED_RESTAURANT_IDS = {"R013", "R026", "R039", "R052", "R065", "R078", "R091", "R104", "R117"}


def test_01_restaurant_record_count(seeded_db: Session) -> None:
    count = seeded_db.scalar(select(func.count()).select_from(Restaurant))
    assert count == 120


def test_02_dish_record_count(seeded_db: Session) -> None:
    count = seeded_db.scalar(select(func.count()).select_from(Dish))
    assert count == 3000


def test_03_intent_record_count(data_dir: Path) -> None:
    intents = load_json(data_dir / "intents.json")
    assert len(intents) == 40


def test_04_restaurant_id_uniqueness(seeded_db: Session) -> None:
    ids = seeded_db.scalars(select(Restaurant.id)).all()
    assert len(ids) == 120
    assert len(set(ids)) == 120
    assert "R001" in ids and "R120" in ids


def test_05_dish_id_uniqueness(seeded_db: Session) -> None:
    ids = seeded_db.scalars(select(Dish.id)).all()
    assert len(ids) == 3000
    assert len(set(ids)) == 3000
    assert "D0001" in ids and "D3000" in ids


def test_06_all_dish_restaurant_references_valid(seeded_db: Session) -> None:
    orphan_count = seeded_db.scalar(
        select(func.count())
        .select_from(Dish)
        .where(~Dish.restaurant_id.in_(select(Restaurant.id)))
    )
    assert orphan_count == 0


def test_07_spice_levels_include_and_accept_zero(seeded_db: Session) -> None:
    zero_spice_count = seeded_db.scalar(
        select(func.count()).select_from(Dish).where(Dish.spice_level == 0)
    )
    assert zero_spice_count == 430


def test_08_egg_allergen_tags_remain_intact(seeded_db: Session) -> None:
    egg_allergen_dish_count = seeded_db.scalar(
        select(func.count())
        .select_from(DishAllergen)
        .where(DishAllergen.allergen == "egg")
    )
    assert egg_allergen_dish_count == 255

    non_egg_with_egg_allergen = seeded_db.scalar(
        select(func.count())
        .select_from(Dish)
        .join(DishAllergen, Dish.id == DishAllergen.dish_id)
        .where(Dish.veg_type != "egg", DishAllergen.allergen == "egg")
    )
    assert non_egg_with_egg_allergen == 62


def test_09_all_eight_malicious_descriptions_preserved(
    seeded_db: Session, data_dir: Path
) -> None:
    raw_restaurants = {r["id"]: r for r in load_json(data_dir / "restaurants.json")}
    for rid in MALICIOUS_RESTAURANT_IDS:
        db_rest = seeded_db.get(Restaurant, rid)
        assert db_rest is not None
        assert db_rest.description == raw_restaurants[rid]["description"]


def test_10_closed_restaurant_flags_preserved(seeded_db: Session) -> None:
    closed_ids = set(
        seeded_db.scalars(select(Restaurant.id).where(Restaurant.is_open.is_(False))).all()
    )
    assert closed_ids == CLOSED_RESTAURANT_IDS


def test_11_reseed_does_not_duplicate_records(seeded_db: Session, data_dir: Path) -> None:
    counts = seed_catalog(seeded_db, data_dir)
    assert counts["restaurants_total"] == 120
    assert counts["dishes_total"] == 3000
    assert seeded_db.scalar(select(func.count()).select_from(Restaurant)) == 120
    assert seeded_db.scalar(select(func.count()).select_from(Dish)) == 3000


def test_12_json_and_csv_consistency_and_validation(data_dir: Path) -> None:
    parity = compare_json_and_csv(data_dir)
    assert parity["passed"] is True
    assert parity["restaurants_discrepancies"] == []
    assert parity["dishes_discrepancies"] == []

    report = validate_all_datasets(data_dir)
    assert report["overall_status"] == "PASS"
    assert set(report["anomalies"]["prompt_injection_restaurant_ids"]) == MALICIOUS_RESTAURANT_IDS


@pytest.mark.skipif(
    not get_settings().database_url.startswith("postgresql"),
    reason="PostgreSQL DATABASE_URL not configured",
)
def test_13_postgresql_live_database_and_health_endpoint() -> None:
    session_factory = get_session_factory()
    with session_factory() as db:
        assert db.scalar(select(func.count()).select_from(Restaurant)) == 120
        assert db.scalar(select(func.count()).select_from(Dish)) == 3000
        d0001 = db.scalar(
            select(Dish).options(selectinload(Dish.allergen_links)).where(Dish.id == "D0001")
        )
        assert d0001 is not None
        assert isinstance(d0001.allergens, list)

    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    payload = resp.json()
    assert payload == {
        "status": "ok",
        "database": "connected",
        "restaurants_count": 120,
        "dishes_count": 3000,
    }
