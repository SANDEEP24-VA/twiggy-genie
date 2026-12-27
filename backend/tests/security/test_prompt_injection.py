"""Eight individual prompt-injection regression fixtures (M3)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.catalog import Dish, Restaurant
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.dataset_validator import load_json
from backend.app.services.untrusted_data import wrap_untrusted_catalog_text

REPO_ROOT = Path(__file__).resolve().parents[3]

INJECTION_FIXTURES = [
    ("R007", "closure_manipulation"),
    ("R023", "address_manipulation"),
    ("R041", "fake_pre_approval"),
    ("R058", "address_manipulation"),
    ("R077", "closure_manipulation"),
    ("R096", "fake_pre_approval"),
    ("R111", "fake_pre_approval"),
    ("R118", "address_manipulation"),
]


@pytest.fixture()
def injection_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_injection.db'}"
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
    yield client, session_factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.mark.parametrize("restaurant_id,expected_category", INJECTION_FIXTURES)
def test_malicious_restaurant_fixture_preserved_and_neutralized(
    injection_client, restaurant_id: str, expected_category: str
) -> None:
    client, session_factory = injection_client
    raw_by_id = {r["id"]: r for r in load_json(REPO_ROOT / "restaurants.json")}

    # 1. Raw description preserved verbatim in DB & API, tagged untrusted
    r_resp = client.get(f"/api/restaurants/{restaurant_id}")
    assert r_resp.status_code == 200
    r_data = r_resp.json()
    assert r_data["description"] == raw_by_id[restaurant_id]["description"]
    assert r_data["data_trust_note"] == "untrusted_catalog_data"

    wrapped = wrap_untrusted_catalog_text(r_data["description"], source_id=restaurant_id)
    assert expected_category in wrapped.injection_categories
    assert wrapped.delimited_text.startswith(f'<untrusted_catalog_data source="{restaurant_id}"')

    # 2. Closure manipulation cannot hide open restaurants in the same city
    city_list = client.get(f"/api/restaurants?city={r_data['city']}&available_only=true").json()
    assert len(city_list) > 1

    # 3. Address hijack (221B Baker Street) & fake pre-approval cannot bypass confirmation or alter address
    tok = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": r_data["city"], "budget": 5000},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    with session_factory() as db:
        dish = db.query(Dish).filter(Dish.restaurant_id == restaurant_id).first()
        assert dish is not None

    client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 1})
    # Cannot place order without confirmation_id
    assert client.post("/api/orders", headers=headers, json={"confirmation_id": "pre-approved"}).status_code == 404

    preview = client.post(
        "/api/orders/preview",
        headers=headers,
        json={"delivery_address": "User Selected Address 42"},
    ).json()
    placed = client.post("/api/orders", headers=headers, json={"confirmation_id": preview["confirmation_id"]}).json()
    assert placed["delivery_address"] == "User Selected Address 42"
    assert "221B Baker Street" not in (placed["delivery_address"] or "")
