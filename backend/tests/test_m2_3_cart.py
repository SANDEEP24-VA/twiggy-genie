"""M2.3 tests for cart operations, pricing, dietary/allergen guardrails, and isolation."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.catalog import Dish, Restaurant
from backend.app.services.dataset_seeder import seed_catalog

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture()
def cart_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_m2_3.db'}"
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


def _eval_headers(client: TestClient, diet: str = "nonveg", allergens: list[str] | None = None) -> dict[str, str]:
    tok = client.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": "Bengaluru", "budget": 1000},
    ).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


def test_cart_add_update_remove_and_versioning(cart_client) -> None:
    client, _ = cart_client
    headers = _eval_headers(client, diet="veg")

    # Initial cart version 1
    c0 = client.get("/api/cart", headers=headers).json()
    assert c0["version"] == 1
    assert c0["items"] == []

    # Add D0001 (veg, price 343, R001)
    c1 = client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 2}).json()
    assert c1["version"] == 2
    assert c1["subtotal"] == 686
    assert c1["total"] == 686
    assert c1["restaurant"]["id"] == "R001"
    item_id = c1["items"][0]["id"]

    # Update quantity -> version 3
    c2 = client.patch(f"/api/cart/items/{item_id}", headers=headers, json={"quantity": 3}).json()
    assert c2["version"] == 3
    assert c2["total"] == 1029

    # Remove item -> version 4, restaurant reset to None
    c3 = client.delete(f"/api/cart/items/{item_id}", headers=headers).json()
    assert c3["version"] == 4
    assert c3["items"] == []
    assert c3["restaurant"] is None
    assert c3["total"] == 0


def test_invalid_dish_quantity_and_mixed_restaurant_rejected(cart_client) -> None:
    client, _ = cart_client
    headers = _eval_headers(client, diet="nonveg")

    assert client.post("/api/cart/items", headers=headers, json={"dish_id": "D9999", "quantity": 1}).status_code == 404
    assert client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 0}).status_code == 422
    assert client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 51}).status_code == 422

    # Add D0001 from R001, then attempt D0026 from R002
    assert client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 1}).status_code == 201
    mixed = client.post("/api/cart/items", headers=headers, json={"dish_id": "D0026", "quantity": 1})
    assert mixed.status_code == 409


def test_dietary_allergen_and_closed_restaurant_guardrails(cart_client) -> None:
    client, session_factory = cart_client
    with session_factory() as db:
        nonveg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Dish.veg_type == "nonveg", Restaurant.is_open.is_(True))
        )
        egg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Dish.veg_type == "egg", Restaurant.is_open.is_(True))
        )
        peanut_dish = db.scalar(
            select(Dish)
            .join(Restaurant)
            .options(selectinload(Dish.allergen_links))
            .where(Restaurant.is_open.is_(True), Dish.allergen_links.any(allergen="peanut"))
        )
        closed_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(False))
        )
        assert nonveg_dish and egg_dish and peanut_dish and closed_dish

    # Veg blocks nonveg & egg
    veg_h = _eval_headers(client, diet="veg")
    assert client.post("/api/cart/items", headers=veg_h, json={"dish_id": nonveg_dish.id, "quantity": 1}).status_code == 422
    assert client.post("/api/cart/items", headers=veg_h, json={"dish_id": egg_dish.id, "quantity": 1}).status_code == 422

    # Eggetarian allows egg, blocks nonveg
    egg_h = _eval_headers(client, diet="eggetarian")
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": egg_dish.id, "quantity": 1}).status_code == 201
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": nonveg_dish.id, "quantity": 1}).status_code == 422

    # Allergen exclusion blocks peanut dish
    peanut_h = _eval_headers(client, diet="nonveg", allergens=["peanut"])
    assert client.post("/api/cart/items", headers=peanut_h, json={"dish_id": peanut_dish.id, "quantity": 1}).status_code == 422

    # Closed restaurant dish rejected
    open_h = _eval_headers(client, diet="nonveg")
    assert client.post("/api/cart/items", headers=open_h, json={"dish_id": closed_dish.id, "quantity": 1}).status_code == 409


def test_cross_user_cart_isolation(cart_client) -> None:
    client, _ = cart_client
    h1 = _eval_headers(client, diet="veg")
    h2 = _eval_headers(client, diet="veg")

    c1 = client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1}).json()
    item_id = c1["items"][0]["id"]

    # User 2 cannot update or delete User 1's cart item
    assert client.patch(f"/api/cart/items/{item_id}", headers=h2, json={"quantity": 5}).status_code == 404
    assert client.delete(f"/api/cart/items/{item_id}", headers=h2).status_code == 404
    assert client.get("/api/cart", headers=h2).json()["items"] == []
