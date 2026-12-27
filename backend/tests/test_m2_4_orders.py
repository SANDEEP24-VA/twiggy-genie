"""M2.4 tests for order preview/placement security, lifecycle, cancellation, and simulator."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import utcnow
from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.order import OrderConfirmation
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.order_service import OrderSimulatorService

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture()
def order_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_m2_4.db'}"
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
    client: TestClient, diet: str = "veg", allergens: list[str] | None = None, budget: int = 1000
) -> dict[str, str]:
    tok = client.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": "Bengaluru", "budget": budget},
    ).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


def test_preview_place_lifecycle_and_simulator(order_client) -> None:
    client, session_factory = order_client
    headers = _eval_headers(client, diet="veg")

    client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 2})
    preview = client.post(
        "/api/orders/preview",
        headers=headers,
        json={"delivery_address": "100ft Rd, Indiranagar"},
    )
    assert preview.status_code == 200
    p_body = preview.json()
    assert p_body["final_amount"] == 686
    assert p_body["requires_high_value_confirm"] is False
    conf_id = p_body["confirmation_id"]

    placed = client.post("/api/orders", headers=headers, json={"confirmation_id": conf_id})
    assert placed.status_code == 201
    o_body = placed.json()
    assert o_body["status"] == "PLACED"
    assert o_body["total_price"] == 686
    assert len(o_body["items"]) == 1
    assert o_body["items"][0]["dish_id"] == "D0001"
    order_id = o_body["id"]

    # Cart cleared after placement
    assert client.get("/api/cart", headers=headers).json()["items"] == []

    # Simulator transitions through full lifecycle
    expected_statuses = ["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    with session_factory() as db:
        sim = OrderSimulatorService(db)
        for next_st in expected_statuses:
            updated = sim.tick(order_id)
            assert updated.status == next_st

    history = client.get("/api/orders", headers=headers).json()
    assert len(history) == 1
    detail = client.get(f"/api/orders/{order_id}", headers=headers).json()
    assert [e["status"] for e in detail["events"]] == ["PLACED", *expected_statuses]


def test_confirmation_replay_expiry_tampering_and_ownership(order_client) -> None:
    client, session_factory = order_client
    h1 = _eval_headers(client, diet="veg")
    h2 = _eval_headers(client, diet="veg")

    client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post("/api/orders/preview", headers=h1, json={}).json()["confirmation_id"]

    # User 2 cannot use User 1's confirmation
    assert client.post("/api/orders", headers=h2, json={"confirmation_id": conf_id}).status_code == 403

    # Invalid confirmation
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": "fake-id"}).status_code == 404

    # Modify cart after preview -> cart_version mismatch rejected (409)
    client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1})
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id}).status_code == 409

    # New preview, then expire it in DB -> rejected (410)
    conf_id2 = client.post("/api/orders/preview", headers=h1, json={}).json()["confirmation_id"]
    with session_factory() as db:
        row = db.get(OrderConfirmation, conf_id2)
        assert row is not None
        row.expires_at = utcnow() - timedelta(seconds=5)
        db.commit()
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id2}).status_code == 410

    # Valid preview placed once, replay rejected (409)
    conf_id3 = client.post("/api/orders/preview", headers=h1, json={}).json()["confirmation_id"]
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id3}).status_code == 201
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id3}).status_code == 409


def test_high_value_gate_and_cancellation_rules(order_client) -> None:
    client, session_factory = order_client
    headers = _eval_headers(client, diet="veg", budget=5000)
    other_headers = _eval_headers(client, diet="veg")

    # 7 * 343 = 2401 > 2000
    client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 7})
    p = client.post("/api/orders/preview", headers=headers, json={}).json()
    assert p["requires_high_value_confirm"] is True
    conf_id = p["confirmation_id"]

    # Rejected without high_value_confirmed=True
    assert client.post("/api/orders", headers=headers, json={"confirmation_id": conf_id}).status_code == 422
    # Succeeds with high_value_confirmed=True
    placed = client.post(
        "/api/orders",
        headers=headers,
        json={"confirmation_id": conf_id, "high_value_confirmed": True},
    )
    assert placed.status_code == 201
    order_id = placed.json()["id"]

    # Other user cannot view or cancel
    assert client.get(f"/api/orders/{order_id}", headers=other_headers).status_code == 404
    assert client.post(f"/api/orders/{order_id}/cancel", headers=other_headers).status_code == 404

    # Eligible cancellation in PLACED
    cancelled = client.post(
        f"/api/orders/{order_id}/cancel",
        headers=headers,
        json={"reason": "Ordered by mistake"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"

    # Place a second order, advance to PREPARING -> cancellation must be rejected (409)
    client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 1})
    conf2 = client.post("/api/orders/preview", headers=headers, json={}).json()["confirmation_id"]
    order2_id = client.post("/api/orders", headers=headers, json={"confirmation_id": conf2}).json()["id"]
    with session_factory() as db:
        sim = OrderSimulatorService(db)
        sim.tick(order2_id)  # ACCEPTED
        sim.tick(order2_id)  # PREPARING
    assert client.post(f"/api/orders/{order2_id}/cancel", headers=headers).status_code == 409
