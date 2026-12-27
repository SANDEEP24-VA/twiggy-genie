"""Authentication, revocation, expiry, and concurrency tests for /mcp."""

from __future__ import annotations

import asyncio
from datetime import timedelta

import httpx
import pytest

from backend.app.core.security import hash_token, utcnow
from backend.app.database.session import get_session_factory
from backend.app.models.auth import AuthToken
from backend.tests.mcp.conftest import issue_eval_token, open_mcp_session


def test_mcp_rejects_missing_invalid_expired_and_revoked_tokens(live_mcp_server: str) -> None:
    init_body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest", "version": "1.0"},
        },
    }
    headers_base = {"Accept": "application/json, text/event-stream"}

    # Missing token -> 401
    r_missing = httpx.post(f"{live_mcp_server}/mcp", json=init_body, headers=headers_base, timeout=5.0)
    assert r_missing.status_code == 401

    # Invalid token -> 401
    r_invalid = httpx.post(
        f"{live_mcp_server}/mcp",
        json=init_body,
        headers={**headers_base, "Authorization": "Bearer totally-invalid"},
        timeout=5.0,
    )
    assert r_invalid.status_code == 401

    # Revoked token via /api/auth/logout -> 401
    tok_rev = issue_eval_token(live_mcp_server)
    assert httpx.post(
        f"{live_mcp_server}/api/auth/logout",
        headers={"Authorization": f"Bearer {tok_rev}"},
        timeout=5.0,
    ).status_code == 204
    r_rev = httpx.post(
        f"{live_mcp_server}/mcp",
        json=init_body,
        headers={**headers_base, "Authorization": f"Bearer {tok_rev}"},
        timeout=5.0,
    )
    assert r_rev.status_code == 401

    # Expired token -> 401
    tok_exp = issue_eval_token(live_mcp_server)
    with get_session_factory()() as db:
        row = db.query(AuthToken).filter(AuthToken.token_hash == hash_token(tok_exp)).one()
        row.expires_at = utcnow() - timedelta(seconds=5)
        db.commit()
    r_exp = httpx.post(
        f"{live_mcp_server}/mcp",
        json=init_body,
        headers={**headers_base, "Authorization": f"Bearer {tok_exp}"},
        timeout=5.0,
    )
    assert r_exp.status_code == 401


@pytest.mark.anyio
async def test_mcp_two_independent_users_concurrent_isolation(live_mcp_server: str) -> None:
    tok1 = issue_eval_token(live_mcp_server, diet="veg", city="Bengaluru")
    tok2 = issue_eval_token(live_mcp_server, diet="veg", city="Bengaluru")

    async def user1_flow() -> dict:
        async with open_mcp_session(live_mcp_server, tok1) as s1:
            await s1.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 2})
            res = await s1.call_tool("view_cart", {})
            return res.structured_content

    async def user2_flow() -> dict:
        async with open_mcp_session(live_mcp_server, tok2) as s2:
            await asyncio.sleep(0.05)
            res = await s2.call_tool("view_cart", {})
            return res.structured_content

    c1, c2 = await asyncio.gather(user1_flow(), user2_flow())
    assert len(c1["items"]) == 1
    assert c1["items"][0]["dish_id"] == "D0001"
    assert c2["items"] == []
