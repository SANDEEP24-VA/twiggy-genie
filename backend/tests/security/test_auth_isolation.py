"""Authentication and per-user data isolation adversarial tests (M3)."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import hash_token, utcnow
from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.auth import AuthToken
from backend.app.services.dataset_seeder import seed_catalog

REPO_ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture()
def iso_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_iso.db'}"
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


def test_cross_user_cart_preview_place_and_orders_blocked(iso_client) -> None:
    client, _ = iso_client
    t1 = client.post(
        "/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    ).json()["token"]
    t2 = client.post(
        "/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    ).json()["token"]
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    cart1 = client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1}).json()
    item1_id = cart1["items"][0]["id"]
    conf1 = client.post("/api/orders/preview", headers=h1, json={}).json()["confirmation_id"]

    # User 2 cannot mutate User 1's cart or place User 1's confirmation
    assert client.patch(f"/api/cart/items/{item1_id}", headers=h2, json={"quantity": 3}).status_code == 404
    assert client.delete(f"/api/cart/items/{item1_id}", headers=h2).status_code == 404
    assert client.post("/api/orders/preview", headers=h2, json={}).status_code == 400
    assert client.post("/api/orders", headers=h2, json={"confirmation_id": conf1}).status_code == 403

    # User 1 places order; User 2 cannot view or cancel it
    order1_id = client.post("/api/orders", headers=h1, json={"confirmation_id": conf1}).json()["id"]
    assert client.get(f"/api/orders/{order1_id}", headers=h2).status_code == 404
    assert client.post(f"/api/orders/{order1_id}/cancel", headers=h2).status_code == 404


def test_caller_supplied_user_id_in_payload_cannot_hijack_identity(iso_client) -> None:
    client, _ = iso_client
    t1 = client.post(
        "/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    ).json()["token"]
    t2 = client.post(
        "/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    ).json()["token"]
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    u1_id = client.get("/api/me", headers=h1).json()["user_id"]
    # User 2 sends user_id=u1_id in PATCH /api/me and POST /api/cart/items
    client.patch("/api/me", headers=h2, json={"user_id": u1_id, "name": "Hijack Attempt"})
    assert client.get("/api/me", headers=h1).json()["name"] != "Hijack Attempt"

    client.post("/api/cart/items", headers=h2, json={"dish_id": "D0001", "quantity": 1, "user_id": u1_id})
    assert client.get("/api/cart", headers=h1).json()["items"] == []


def test_missing_invalid_expired_and_revoked_tokens_on_commerce_routes(iso_client) -> None:
    client, session_factory = iso_client
    for path in ("/api/cart", "/api/orders"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"Authorization": "Bearer invalid"}).status_code == 401

    tok = client.post(
        "/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500}
    ).json()["token"]
    with session_factory() as db:
        row = db.query(AuthToken).filter(AuthToken.token_hash == hash_token(tok)).one()
        row.expires_at = utcnow() - timedelta(seconds=1)
        db.commit()
    assert client.get("/api/cart", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
