"""M2.1 tests for authentication, user profiles, isolation, and POST /api/eval/token."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.core.security import hash_token, utcnow
from backend.app.database.session import Base, build_engine, get_db, get_session_factory
from backend.app.main import app
from backend.app.models.auth import AuthToken


@pytest.fixture()
def auth_client(tmp_path: Path):
    """TestClient backed by an isolated SQLite DB per test."""
    url = f"sqlite:///{tmp_path / 'test_m2_1.db'}"
    engine = build_engine(url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(engine)

    def override_get_db():
        with session_factory() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield client, session_factory
    app.dependency_overrides.clear()
    engine.dispose()


def test_signup_login_and_me(auth_client) -> None:
    client, _ = auth_client
    r = client.post(
        "/api/auth/signup",
        json={
            "email": "alice@example.com",
            "password": "StrongPassword123!",
            "name": "Alice",
            "city": "Bengaluru",
            "diet": "veg",
            "allergens": ["Peanut"],
            "default_budget": 450,
        },
    )
    assert r.status_code == 201
    data = r.json()
    assert "token" in data and data["token_type"] == "bearer"

    me = client.get("/api/me", headers={"Authorization": f"Bearer {data['token']}"})
    assert me.status_code == 200
    profile = me.json()
    assert profile["email"] == "alice@example.com"
    assert profile["allergens"] == ["peanut"]
    assert profile["is_eval"] is False

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    assert login.json()["token"] != data["token"]


def test_incorrect_password_and_duplicate_email(auth_client) -> None:
    client, _ = auth_client
    payload = {"email": "bob@example.com", "password": "Password123!", "name": "Bob"}
    assert client.post("/api/auth/signup", json=payload).status_code == 201
    dup = client.post("/api/auth/signup", json=payload)
    assert dup.status_code == 409

    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401


def test_invalid_expired_and_revoked_tokens(auth_client) -> None:
    client, session_factory = auth_client
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer totally-invalid"}).status_code == 401

    r = client.post(
        "/api/auth/signup",
        json={"email": "carol@example.com", "password": "Password123!", "name": "Carol"},
    )
    token = r.json()["token"]

    # Logout revokes token
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"}).status_code == 204
    assert client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401

    # Login again and force expiry in DB
    login_tok = client.post(
        "/api/auth/login",
        json={"email": "carol@example.com", "password": "Password123!"},
    ).json()["token"]
    with session_factory() as db:
        row = db.query(AuthToken).filter(AuthToken.token_hash == hash_token(login_tok)).one()
        row.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()
    assert client.get("/api/me", headers={"Authorization": f"Bearer {login_tok}"}).status_code == 401


def test_profile_update_and_per_user_isolation(auth_client) -> None:
    client, _ = auth_client
    t1 = client.post(
        "/api/auth/signup",
        json={"email": "u1@example.com", "password": "Password123!", "name": "User One"},
    ).json()["token"]
    t2 = client.post(
        "/api/auth/signup",
        json={"email": "u2@example.com", "password": "Password123!", "name": "User Two"},
    ).json()["token"]

    upd = client.patch(
        "/api/me",
        headers={"Authorization": f"Bearer {t1}"},
        json={
            "diet": "jain",
            "allergens": ["Dairy", "Soy"],
            "delivery_address": "100ft Rd, Indiranagar",
            "delivery_lat": 12.9716,
            "delivery_lng": 77.6412,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["diet"] == "jain"
    assert upd.json()["allergens"] == ["dairy", "soy"]

    u2_me = client.get("/api/me", headers={"Authorization": f"Bearer {t2}"}).json()
    assert u2_me["name"] == "User Two"
    assert u2_me["diet"] == "veg"
    assert u2_me["user_id"] != upd.json()["user_id"]


def test_eval_token_exact_schema_fresh_users_diets_and_cities(auth_client) -> None:
    client, _ = auth_client
    # Exact response schema: only {"token": "..."}
    res = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    )
    assert res.status_code == 200
    body = res.json()
    assert list(body.keys()) == ["token"]

    # Repeated requests create fresh users
    res2 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    )
    assert res2.status_code == 200
    uid1 = client.get("/api/me", headers={"Authorization": f"Bearer {body['token']}"}).json()["user_id"]
    uid2 = client.get("/api/me", headers={"Authorization": f"Bearer {res2.json()['token']}"}).json()["user_id"]
    assert uid1 != uid2

    # All 4 diets
    for diet in ("veg", "jain", "eggetarian", "nonveg"):
        r = client.post(
            "/api/eval/token",
            json={"diet": diet, "allergens": [], "city": "Mumbai", "budget": 400},
        )
        assert r.status_code == 200

    # All 6 cities
    for city in ("Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"):
        r = client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": [], "city": city, "budget": 300},
        )
        assert r.status_code == 200

    # Invalid inputs rejected
    assert client.post("/api/eval/token", json={"diet": "vegan", "allergens": [], "city": "Bengaluru", "budget": 300}).status_code == 422
    assert client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Kolkata", "budget": 300}).status_code == 422
    assert client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 0}).status_code == 422
