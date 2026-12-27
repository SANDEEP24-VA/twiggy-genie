"""Deterministic order-consent & high-value (>2000) approval tests (M5)."""

from __future__ import annotations

import httpx
import pytest

from backend.app.database.session import get_session_factory
from backend.app.repositories.auth_repo import AuthRepository
from backend.app.schemas.agent import AgentChatRequest
from backend.app.services.agent_service import AgentService
from backend.tests.agent.conftest import (
    FakeGroqClient,
    issue_token,
    make_text_response,
    make_tool_response,
)


def _user(db, base_url: str, token: str):
    uid = httpx.get(
        f"{base_url}/api/me", headers={"Authorization": f"Bearer {token}"}, timeout=5.0
    ).json()["user_id"]
    u = AuthRepository(db).get_user_by_id(uid)
    assert u is not None
    return u


@pytest.mark.anyio
async def test_consent_blocks_direct_place_vague_replies_and_unrelated_yes(
    agent_live_server: str,
) -> None:
    tok = issue_token(agent_live_server, diet="veg", budget=2000)

    # 1. Unrelated "yes" with no pending preview does not place an order
    with get_session_factory()() as db:
        r0 = await AgentService(
            db,
            groq_client=FakeGroqClient([make_text_response("How can I help?")]),
            mcp_server_url=f"{agent_live_server}/mcp",
        ).chat(user=_user(db, agent_live_server, tok), bearer_token=tok, payload=AgentChatRequest(message="yes"))
        assert r0.pending_action is None
        assert httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []

    # 2. LLM attempting direct place_order is blocked; add_to_cart + preview_order sets awaiting_confirm
    fake_preview = FakeGroqClient([
        make_tool_response([("tc1", "add_to_cart", {"dish_id": "D0001", "quantity": 1})]),
        make_tool_response([("tc2", "place_order", {"confirmation_id": "guessed"})]),
        make_tool_response([("tc3", "preview_order", {})]),
        make_text_response("Preview ready: 1x Mysore Masala Dosa for ₹343. Reply 'confirm order' to place."),
    ])
    with get_session_factory()() as db:
        r1 = await AgentService(
            db, groq_client=fake_preview, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message="Order D0001", conversation_id=r0.conversation_id),
        )
        assert any(t.tool_name == "place_order" and t.status == "blocked" for t in r1.tool_trace)
        assert r1.pending_action is not None and r1.pending_action.stage == "awaiting_confirm"
        # confirmation_id must be redacted in traces
        preview_trace = next(t for t in r1.tool_trace if t.tool_name == "preview_order")
        assert preview_trace.data["confirmation_id"] == "[REDACTED]"

    # 3. Vague replies ("looks good", "okay", "great") do NOT place the order
    for vague in ("looks good", "okay", "great"):
        with get_session_factory()() as db:
            rv = await AgentService(
                db,
                groq_client=FakeGroqClient([make_text_response("Please reply 'confirm order' if you want me to place it.")]),
                mcp_server_url=f"{agent_live_server}/mcp",
            ).chat(
                user=_user(db, agent_live_server, tok),
                bearer_token=tok,
                payload=AgentChatRequest(message=vague, conversation_id=r1.conversation_id),
            )
            assert rv.pending_action is not None
            assert httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []

    # 4. Clear affirmative places exactly one order via real /mcp
    with get_session_factory()() as db:
        r_ok = await AgentService(
            db,
            groq_client=FakeGroqClient([]),  # Deterministic controller handles placement directly!
            mcp_server_url=f"{agent_live_server}/mcp",
        ).chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message="yes, place the order", conversation_id=r1.conversation_id),
        )
        assert r_ok.pending_action is None
        assert r_ok.tool_trace[0].tool_name == "place_order"
        assert r_ok.tool_trace[0].status == "ok"

    orders = httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json()
    assert len(orders) == 1
    assert orders[0]["status"] == "PLACED"


@pytest.mark.anyio
async def test_stale_cart_and_high_value_two_step_approval(agent_live_server: str) -> None:
    tok = issue_token(agent_live_server, diet="veg", budget=5000)

    # Preview 7x D0001 (₹2,401 > ₹2,000)
    fake1 = FakeGroqClient([
        make_tool_response([("tc1", "add_to_cart", {"dish_id": "D0001", "quantity": 7})]),
        make_tool_response([("tc2", "preview_order", {})]),
        make_text_response("Preview ready for ₹2,401. Please confirm."),
    ])
    with get_session_factory()() as db:
        r1 = await AgentService(
            db, groq_client=fake1, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(user=_user(db, agent_live_server, tok), bearer_token=tok, payload=AgentChatRequest(message="7 dosas"))
        assert r1.pending_action is not None
        assert r1.pending_action.requires_high_value_confirm is True
        assert r1.pending_action.stage == "awaiting_confirm"

    # First clear confirmation transitions to awaiting_high_value_confirm (does NOT place yet!)
    with get_session_factory()() as db:
        r2 = await AgentService(
            db, groq_client=FakeGroqClient([]), mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message="confirm order", conversation_id=r1.conversation_id),
        )
        assert r2.pending_action is not None
        assert r2.pending_action.stage == "awaiting_high_value_confirm"
        assert httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []

    # Second explicit confirmation places the > 2000 order
    with get_session_factory()() as db:
        r3 = await AgentService(
            db, groq_client=FakeGroqClient([]), mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message="I confirm this high-value order", conversation_id=r1.conversation_id),
        )
        assert r3.pending_action is None
        assert r3.tool_trace[0].tool_name == "place_order"
        assert r3.tool_trace[0].status == "ok"

    orders = httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json()
    assert len(orders) == 1
    assert orders[0]["total_price"] == 2401
