"""M2.2 tests for restaurant discovery, menu filtering, overnight IST hours, and ETA."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.geo import (
    CITY_REFERENCE_COORDS,
    IST,
    calculate_travel_minutes,
    is_restaurant_available,
    is_within_open_hours,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture()
def catalog_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_m2_2.db'}"
    engine = build_engine(url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(engine)
    with session_factory() as db:
        seed_catalog(db, REPO_ROOT)

    def override_get_db():
        with session_factory() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()
    engine.dispose()


def test_restaurant_filters_and_exact_lookup(catalog_client: TestClient) -> None:
    # City filter: 20 restaurants in Bengaluru
    res = catalog_client.get("/api/restaurants?city=Bengaluru")
    assert res.status_code == 200
    bengaluru = res.json()
    assert len(bengaluru) == 20
    assert all(r["city"] == "Bengaluru" for r in bengaluru)

    # Cuisine + min_rating + price_band filters
    filtered = catalog_client.get(
        "/api/restaurants?city=Bengaluru&cuisine=South%20Indian&min_rating=4.0&price_band=2"
    )
    assert filtered.status_code == 200
    for r in filtered.json():
        assert r["cuisine"] == "South Indian"
        assert r["rating"] >= 4.0
        assert r["price_band"] == 2

    # Exact lookup R001 and R013 (closed)
    r001 = catalog_client.get("/api/restaurants/R001")
    assert r001.status_code == 200
    assert r001.json()["id"] == "R001"
    assert r001.json()["data_trust_note"] == "untrusted_catalog_data"

    r013 = catalog_client.get("/api/restaurants/R013")
    assert r013.status_code == 200
    assert r013.json()["is_open"] is False
    assert r013.json()["currently_available"] is False

    # Missing restaurant returns 404
    assert catalog_client.get("/api/restaurants/R999").status_code == 404


def test_menu_filters_and_dish_lookup(catalog_client: TestClient) -> None:
    # Eval user in Bengaluru with veg + peanut allergy
    tok = catalog_client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    menu = catalog_client.get("/api/restaurants/R001/menu?max_price=350&max_spice=4", headers=headers)
    assert menu.status_code == 200
    body = menu.json()
    assert body["restaurant"]["id"] == "R001"
    assert len(body["dishes"]) > 0
    for d in body["dishes"]:
        assert d["veg_type"] == "veg"
        assert "peanut" not in d["allergens"]
        assert d["price"] <= 350
        assert d["spice_level"] <= 4
        assert d["estimated_eta_minutes"] == d["prep_minutes"] + d["estimated_travel_minutes"]

    # Jain filter
    jain_menu = catalog_client.get("/api/restaurants/R001/menu?diet=jain&jain_friendly=true")
    assert jain_menu.status_code == 200
    for d in jain_menu.json()["dishes"]:
        assert d["veg_type"] == "veg"
        assert d["jain_friendly"] is True

    # Exact dish lookup D0001
    d0001 = catalog_client.get("/api/dishes/D0001", headers=headers)
    assert d0001.status_code == 200
    assert d0001.json()["id"] == "D0001"
    assert d0001.json()["is_compatible"] is True


def test_asia_kolkata_open_hours_and_overnight_window() -> None:
    # Standard 10:00-23:00
    noon = datetime(2026, 12, 27, 12, 0, tzinfo=IST)
    late_night = datetime(2026, 12, 27, 23, 30, tzinfo=IST)
    assert is_within_open_hours("10:00-23:00", noon) is True
    assert is_within_open_hours("10:00-23:00", late_night) is False

    # Overnight 18:00-02:00
    after_midnight = datetime(2026, 12, 28, 1, 15, tzinfo=IST)
    afternoon = datetime(2026, 12, 27, 15, 0, tzinfo=IST)
    assert is_within_open_hours("18:00-02:00", after_midnight) is True
    assert is_within_open_hours("18:00-02:00", afternoon) is False

    # is_open=False overrides open_hours
    assert is_restaurant_available(False, "10:00-23:00", noon) is False


def test_eta_uses_saved_coords_or_city_reference(catalog_client: TestClient) -> None:
    # Eval user without coordinates uses deterministic city reference coords
    tok = catalog_client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    r001 = catalog_client.get("/api/restaurants/R001", headers=headers).json()
    ref_lat, ref_lng = CITY_REFERENCE_COORDS["Bengaluru"]
    expected_travel = calculate_travel_minutes(r001["lat"], r001["lng"], ref_lat, ref_lng)
    assert r001["estimated_travel_minutes"] == expected_travel

    # Updating user delivery coordinates changes ETA deterministically
    catalog_client.patch(
        "/api/me",
        headers=headers,
        json={"delivery_lat": r001["lat"], "delivery_lng": r001["lng"]},
    )
    r001_near = catalog_client.get("/api/restaurants/R001", headers=headers).json()
    assert r001_near["estimated_travel_minutes"] == 5
