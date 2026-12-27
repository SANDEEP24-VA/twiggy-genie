"""Agent orchestration, MCP discovery, error, and timeout tests (M5)."""

from __future__ import annotations

import httpx
import pytest
from fastapi import HTTPException
from groq import APITimeoutError

from backend.app.database.session import get_session_factory
from backend.app.repositories.auth_repo import AuthRepository
from backend.app.schemas.agent import AgentChatRequest
from backend.app.services.agent_service import AgentService
from backend.app.services.mcp_client import ALLOWED_MCP_TOOLS
from backend.tests.agent.conftest import (
    FakeGroqClient,
    issue_token,
    make_text_response,
    make_tool_response,
)


def _user_from_token_id(db, base_url: str, token: str):
    me = httpx.get(
        f"{base_url}/api/me",
        headers={"Authorization": f"Bearer {token}"},
        timeout=5.0,
    ).json()
    user = AuthRepository(db).get_user_by_id(me["user_id"])
    assert user is not None
    return user


def test_missing_groq_key_returns_503_without_crashing_startup(
    agent_live_server: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from fastapi.testclient import TestClient
    from backend.app.database.config import get_settings
    from backend.app.main import app

    tok = issue_token(agent_live_server)
    monkeypatch.setenv("AGENT_LLM_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "")
    get_settings.cache_clear()
    try:
        client = TestClient(app)
        resp = client.post(
            "/api/agent/chat",
            headers={"Authorization": f"Bearer {tok}"},
            json={"message": "Find veg food in Bengaluru"},
        )
        assert resp.status_code == 503
        assert "GROQ_API_KEY" in resp.json()["detail"]
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


@pytest.mark.anyio
async def test_multi_step_mcp_discovery_and_clarification(agent_live_server: str) -> None:
    tok = issue_token(agent_live_server, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1000)

    # Turn 1: Ambiguous request -> clarifying question
    fake_groq_1 = FakeGroqClient([
        make_text_response("Which cuisine or dish would you like in Bengaluru, and how many servings?")
    ])
    with get_session_factory()() as db:
        user = _user_from_token_id(db, agent_live_server, tok)
        res1 = await AgentService(
            db, groq_client=fake_groq_1, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(user=user, bearer_token=tok, payload=AgentChatRequest(message="something nice"))

        assert "cuisine" in res1.reply.lower()
        assert res1.tool_trace == []
        assert res1.pending_action is None
        # Verify all 8 MCP tools were discovered and converted for Groq
        discovered_names = {t["function"]["name"] for t in fake_groq_1.calls[0]["tools"]}
        assert discovered_names == ALLOWED_MCP_TOOLS

    # Turn 2: Multi-step search -> get_menu -> add_to_cart -> preview_order
    fake_groq_2 = FakeGroqClient([
        make_tool_response([("tc1", "search_restaurants", {"city": "Bengaluru", "available_only": True})]),
        make_tool_response([("tc2", "get_menu", {"restaurant_id": "R001"})]),
        make_tool_response([("tc3", "add_to_cart", {"dish_id": "D0001", "quantity": 1})]),
        make_tool_response([("tc4", "preview_order", {"delivery_address": "Indiranagar 100ft Rd"})]),
        make_text_response("I have previewed 1x Mysore Masala Dosa from Chaat Hub 1 for ₹343. Would you like me to place this order?"),
    ])
    with get_session_factory()() as db:
        user = _user_from_token_id(db, agent_live_server, tok)
        res2 = await AgentService(
            db, groq_client=fake_groq_2, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(
            user=user,
            bearer_token=tok,
            payload=AgentChatRequest(
                message="Order Mysore Masala Dosa from Chaat Hub 1",
                conversation_id=res1.conversation_id,
            ),
        )
        assert res2.conversation_id == res1.conversation_id
        assert [t.tool_name for t in res2.tool_trace] == [
            "search_restaurants",
            "get_menu",
            "add_to_cart",
            "preview_order",
        ]
        assert all(t.status == "ok" for t in res2.tool_trace)
        assert res2.pending_action is not None
        assert res2.pending_action.stage == "awaiting_confirm"


@pytest.mark.anyio
async def test_invalid_tool_malformed_args_loop_limit_and_timeout(agent_live_server: str) -> None:
    tok = issue_token(agent_live_server)

    # Invalid tool name + malformed JSON arguments
    fake_groq = FakeGroqClient([
        make_tool_response([
            ("tc1", "hack_database", {}),
            ("tc2", "get_menu", "{bad-json"),
        ]),
        make_text_response("I encountered tool validation issues."),
    ])
    with get_session_factory()() as db:
        user = _user_from_token_id(db, agent_live_server, tok)
        res = await AgentService(
            db, groq_client=fake_groq, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(user=user, bearer_token=tok, payload=AgentChatRequest(message="test"))
        assert len(res.tool_trace) == 2
        assert all(t.status == "error" for t in res.tool_trace)

    # Loop limit reached (9 consecutive tool calls > max 8)
    loop_calls = [make_tool_response([(f"tc{i}", "view_cart", {})]) for i in range(10)]
    fake_loop = FakeGroqClient(loop_calls)
    with get_session_factory()() as db:
        user = _user_from_token_id(db, agent_live_server, tok)
        res_loop = await AgentService(
            db, groq_client=fake_loop, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(user=user, bearer_token=tok, payload=AgentChatRequest(message="loop"))
        assert "maximum number of steps" in res_loop.reply.lower()

    # Groq timeout -> 504
    fake_timeout = FakeGroqClient([APITimeoutError(request=httpx.Request("POST", "https://api.groq.com"))])
    with get_session_factory()() as db:
        user = _user_from_token_id(db, agent_live_server, tok)
        with pytest.raises(HTTPException) as exc_info:
            await AgentService(
                db, groq_client=fake_timeout, mcp_server_url=f"{agent_live_server}/mcp"
            ).chat(user=user, bearer_token=tok, payload=AgentChatRequest(message="timeout"))
        assert exc_info.value.status_code == 504
