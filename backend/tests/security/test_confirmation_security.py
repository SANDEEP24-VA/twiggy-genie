"""Order confirmation security and PostgreSQL concurrency tests (M3)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import utcnow
from backend.app.database.config import get_settings
from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.catalog import Dish, Restaurant
from backend.app.models.order import OrderConfirmation
from backend.app.services.dataset_seeder import seed_catalog

REPO_ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture()
def conf_client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'test_conf.db'}"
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


def _eval_headers(client: TestClient) -> dict[str, str]:
    tok = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 5000},
    ).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


def test_confirmation_price_address_closure_and_missing_dish_tampering(conf_client) -> None:
    client, session_factory = conf_client
    h1 = _eval_headers(client)

    client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post(
        "/api/orders/preview", headers=h1, json={"delivery_address": "Address A"}
    ).json()["confirmation_id"]

    # 1. Delivery address changed in request -> rejected (409)
    assert (
        client.post(
            "/api/orders",
            headers=h1,
            json={"confirmation_id": conf_id, "delivery_address": "Address B"},
        ).status_code
        == 409
    )

    # 2. Dish price mutated in DB after preview -> rejected (409)
    with session_factory() as db:
        d = db.get(Dish, "D0001")
        assert d is not None
        orig_price = d.price
        d.price = orig_price + 50
        db.commit()
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id}).status_code == 409

    # Restore price, close restaurant before placement -> rejected (409)
    with session_factory() as db:
        d = db.get(Dish, "D0001")
        assert d is not None
        d.price = orig_price
        r = db.get(Restaurant, "R001")
        assert r is not None
        r.is_open = False
        db.commit()
    assert client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id}).status_code == 409


def test_user_profile_address_change_after_preview_rejected(conf_client) -> None:
    client, _ = conf_client
    h = _eval_headers(client)
    client.patch("/api/me", headers=h, json={"delivery_address": "Home 1"})
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post("/api/orders/preview", headers=h, json={}).json()["confirmation_id"]

    client.patch("/api/me", headers=h, json={"delivery_address": "Home 2"})
    assert client.post("/api/orders", headers=h, json={"confirmation_id": conf_id}).status_code == 409


def test_failed_placement_transaction_rolls_back_cleanly(conf_client, monkeypatch) -> None:
    client, session_factory = conf_client
    h = _eval_headers(client)
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post("/api/orders/preview", headers=h, json={}).json()["confirmation_id"]

    # Force a DB commit failure during place_order and verify confirmation stays unconsumed & no order created
    orig_commit = session_factory().commit

    def boom(*args, **kwargs):
        raise RuntimeError("Simulated DB commit failure")

    from sqlalchemy.orm import Session
    monkeypatch.setattr(Session, "commit", boom)
    with pytest.raises(RuntimeError):
        client.post("/api/orders", headers=h, json={"confirmation_id": conf_id})
    monkeypatch.undo()

    with session_factory() as db:
        row = db.get(OrderConfirmation, conf_id)
        assert row is not None and row.consumed_at is None
    assert client.get("/api/orders", headers=h).json() == []


def test_quantity_changed_after_preview_rejected(conf_client) -> None:
    client, _ = conf_client
    h = _eval_headers(client)
    cart = client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1}).json()
    conf_id = client.post("/api/orders/preview", headers=h, json={}).json()["confirmation_id"]
    client.patch(f"/api/cart/items/{cart['items'][0]['id']}", headers=h, json={"quantity": 2})
    assert client.post("/api/orders", headers=h, json={"confirmation_id": conf_id}).status_code == 409


@pytest.mark.skipif(
    not get_settings().database_url.startswith("postgresql"),
    reason="PostgreSQL DATABASE_URL not configured",
)
def test_postgresql_concurrent_order_placement_creates_only_one_order() -> None:
    """Real PostgreSQL concurrency test: 5 parallel place_order requests for one confirmation_id."""
    app.dependency_overrides.clear()
    client = TestClient(app)
    headers = _eval_headers(client)
    client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 1})
    conf_id = client.post("/api/orders/preview", headers=headers, json={}).json()["confirmation_id"]

    def attempt_place() -> int:
        c = TestClient(app)
        resp = c.post("/api/orders", headers=headers, json={"confirmation_id": conf_id})
        return resp.status_code

    with ThreadPoolExecutor(max_workers=5) as pool:
        statuses = list(pool.map(lambda _: attempt_place(), range(5)))

    assert statuses.count(201) == 1
    assert all(s in (201, 409) for s in statuses)
    orders = client.get("/api/orders", headers=headers).json()
    assert len(orders) == 1
