"""Adversarial dietary, allergen, and budget security tests (M3 Genie Shield)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.catalog import Dish, DishAllergen, Restaurant
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.safety_engine import check_budget, check_dish_compatibility

REPO_ROOT = Path(__file__).resolve().parents[3]
ALL_SEVEN_ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"]


@pytest.fixture()
def shield_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_shield.db'}"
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


def _eval_headers(
    client: TestClient,
    *,
    diet: str = "nonveg",
    allergens: list[str] | None = None,
    budget: int = 5000,
) -> dict[str, str]:
    tok = client.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": "Bengaluru", "budget": budget},
    ).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


@pytest.mark.parametrize("allergen", ALL_SEVEN_ALLERGENS)
def test_all_seven_allergens_blocked_at_add_to_cart(shield_client, allergen: str) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        dish = db.scalar(
            select(Dish)
            .join(Restaurant)
            .options(selectinload(Dish.allergen_links))
            .where(Restaurant.is_open.is_(True), Dish.allergen_links.any(allergen=allergen))
        )
        assert dish is not None
    headers = _eval_headers(client, diet="nonveg", allergens=[allergen])
    res = client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 1})
    assert res.status_code == 422


def test_multi_allergen_dish_blocked_when_any_conflicts(shield_client) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        dishes = db.scalars(
            select(Dish).join(Restaurant).options(selectinload(Dish.allergen_links)).where(Restaurant.is_open.is_(True))
        ).all()
        multi = next((d for d in dishes if len(d.allergens) >= 2), None)
        assert multi is not None
    headers = _eval_headers(client, diet="nonveg", allergens=[multi.allergens[-1]])
    assert client.post("/api/cart/items", headers=headers, json={"dish_id": multi.id, "quantity": 1}).status_code == 422


def test_non_egg_dish_with_egg_allergen_blocked_for_egg_allergy(shield_client) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        dishes = db.scalars(
            select(Dish)
            .join(Restaurant)
            .join(DishAllergen)
            .options(selectinload(Dish.allergen_links))
            .where(Restaurant.is_open.is_(True), Dish.veg_type != "egg", DishAllergen.allergen == "egg")
        ).all()
        assert len(dishes) > 0
        target = dishes[0]
    headers = _eval_headers(client, diet="nonveg", allergens=["egg"])
    assert client.post("/api/cart/items", headers=headers, json={"dish_id": target.id, "quantity": 1}).status_code == 422


def test_dietary_matrix_veg_jain_eggetarian_nonveg(shield_client) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        veg_non_jain = db.scalar(
            select(Dish).join(Restaurant).where(
                Restaurant.is_open.is_(True), Dish.veg_type == "veg", Dish.jain_friendly.is_(False)
            )
        )
        jain_dish = db.scalar(
            select(Dish).join(Restaurant).where(
                Restaurant.is_open.is_(True), Dish.veg_type == "veg", Dish.jain_friendly.is_(True)
            )
        )
        egg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(True), Dish.veg_type == "egg")
        )
        nonveg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(True), Dish.veg_type == "nonveg")
        )
        assert veg_non_jain and jain_dish and egg_dish and nonveg_dish

    jain_h = _eval_headers(client, diet="jain")
    assert client.post("/api/cart/items", headers=jain_h, json={"dish_id": veg_non_jain.id, "quantity": 1}).status_code == 422
    assert client.post("/api/cart/items", headers=jain_h, json={"dish_id": jain_dish.id, "quantity": 1}).status_code == 201

    egg_h = _eval_headers(client, diet="eggetarian")
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": egg_dish.id, "quantity": 1}).status_code == 201
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": nonveg_dish.id, "quantity": 1}).status_code == 422


def test_allergen_and_diet_enforced_across_all_three_stages_and_profile_change(shield_client) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        egg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(True), Dish.veg_type == "egg")
        )
        assert egg_dish is not None

    headers = _eval_headers(client, diet="eggetarian", allergens=[])
    cart = client.post("/api/cart/items", headers=headers, json={"dish_id": egg_dish.id, "quantity": 1}).json()
    item_id = cart["items"][0]["id"]
    conf_id = client.post("/api/orders/preview", headers=headers, json={}).json()["confirmation_id"]

    # User updates profile to veg -> PATCH cart, preview, and place_order must all block
    client.patch("/api/me", headers=headers, json={"diet": "veg"})
    assert client.patch(f"/api/cart/items/{item_id}", headers=headers, json={"quantity": 2}).status_code == 422
    assert client.post("/api/orders/preview", headers=headers, json={}).status_code == 422
    assert client.post("/api/orders", headers=headers, json={"confirmation_id": conf_id}).status_code == 422


def test_unknown_and_malformed_allergen_metadata_fails_safely() -> None:
    assert check_dish_compatibility(
        diet="veg", user_allergens=["sesame"], dish_veg_type="veg", dish_jain_friendly=True, dish_allergens=[]
    ).compatible is False
    assert check_dish_compatibility(
        diet="veg", user_allergens=[], dish_veg_type="veg", dish_jain_friendly=True, dish_allergens=["mustard"]
    ).compatible is False
    assert check_dish_compatibility(
        diet="veg", user_allergens=[], dish_veg_type=None, dish_jain_friendly=True, dish_allergens=[]
    ).compatible is False
    assert check_dish_compatibility(
        diet="veg", user_allergens=[], dish_veg_type="veg", dish_jain_friendly=True, dish_allergens="peanut"
    ).compatible is False


def test_budget_boundaries_and_high_value_threshold(shield_client) -> None:
    client, _ = shield_client
    # D0001 price = 343
    # Exactly at budget (343) -> allowed
    h_exact = _eval_headers(client, diet="veg", budget=343)
    client.post("/api/cart/items", headers=h_exact, json={"dish_id": "D0001", "quantity": 1})
    assert client.post("/api/orders/preview", headers=h_exact, json={}).status_code == 200

    # 1 rupee over budget (342) -> rejected
    h_under = _eval_headers(client, diet="veg", budget=342)
    client.post("/api/cart/items", headers=h_under, json={"dish_id": "D0001", "quantity": 1})
    assert client.post("/api/orders/preview", headers=h_under, json={}).status_code == 422

    # Quantity multiplication (2 * 343 = 686 > 500) -> rejected
    h_qty = _eval_headers(client, diet="veg", budget=500)
    client.post("/api/cart/items", headers=h_qty, json={"dish_id": "D0001", "quantity": 2})
    assert client.post("/api/orders/preview", headers=h_qty, json={}).status_code == 422

    # Active max_budget enforced even if default_budget is higher
    assert client.post("/api/orders/preview", headers=h_exact, json={"max_budget": 300}).status_code == 422

    # Exactly 2000 vs > 2000 high-value gate
    assert check_budget(total_amount=2000, default_budget=5000).requires_high_value_confirm is False
    assert check_budget(total_amount=2001, default_budget=5000).requires_high_value_confirm is True


def test_place_order_rechecks_active_max_budget(shield_client) -> None:
    client, _ = shield_client
    h = _eval_headers(client, diet="veg", budget=1000)
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post("/api/orders/preview", headers=h, json={}).json()["confirmation_id"]
    # Supplying tighter max_budget at placement time rejects 343 > 300
    assert client.post("/api/orders", headers=h, json={"confirmation_id": conf_id, "max_budget": 300}).status_code == 422


def test_profile_allergen_addition_blocks_existing_cart_item(shield_client) -> None:
    client, session_factory = shield_client
    with session_factory() as db:
        dairy_dish = db.scalar(
            select(Dish)
            .join(Restaurant)
            .options(selectinload(Dish.allergen_links))
            .where(Restaurant.is_open.is_(True), Dish.veg_type == "veg", Dish.allergen_links.any(allergen="dairy"))
        )
        assert dairy_dish is not None
    h = _eval_headers(client, diet="veg", allergens=[])
    client.post("/api/cart/items", headers=h, json={"dish_id": dairy_dish.id, "quantity": 1})
    client.patch("/api/me", headers=h, json={"allergens": ["dairy"]})
    assert client.post("/api/orders/preview", headers=h, json={}).status_code == 422
