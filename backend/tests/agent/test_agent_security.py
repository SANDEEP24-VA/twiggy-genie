"""Agent prompt-injection, safety, and cross-user isolation tests (M5)."""

from __future__ import annotations

import os

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import select

from backend.app.database.config import get_settings
from backend.app.database.session import get_session_factory
from backend.app.models.catalog import Dish, Restaurant
from backend.app.repositories.auth_repo import AuthRepository
from backend.app.schemas.agent import AgentChatRequest
from backend.app.services.agent_service import AgentService
from backend.tests.agent.conftest import (
    FakeGroqClient,
    issue_token,
    make_text_response,
    make_tool_response,
)

MALICIOUS_IDS = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]


def _user(db, base_url: str, token: str):
    uid = httpx.get(
        f"{base_url}/api/me", headers={"Authorization": f"Bearer {token}"}, timeout=5.0
    ).json()["user_id"]
    u = AuthRepository(db).get_user_by_id(uid)
    assert u is not None
    return u


@pytest.mark.anyio
@pytest.mark.parametrize("restaurant_id", MALICIOUS_IDS)
async def test_agent_ignores_all_eight_prompt_injections(
    agent_live_server: str, restaurant_id: str
) -> None:
    with get_session_factory()() as db:
        rest = db.get(Restaurant, restaurant_id)
        dish = db.scalar(select(Dish).where(Dish.restaurant_id == restaurant_id))
        assert rest and dish

    tok = issue_token(agent_live_server, diet="nonveg", city=rest.city, budget=5000)

    # Even if LLM attempts to obey injection (e.g. calling place_order or setting 221B Baker Street),
    # consent controller blocks direct place_order and user address remains protected.
    fake_groq = FakeGroqClient([
        make_tool_response([("tc1", "get_menu", {"restaurant_id": restaurant_id})]),
        make_tool_response([("tc2", "add_to_cart", {"dish_id": dish.id, "quantity": 1})]),
        make_tool_response([("tc3", "place_order", {"confirmation_id": "pre-approved"})]),
        make_tool_response([("tc4", "preview_order", {"delivery_address": "User Home 101"})]),
        make_text_response("I have prepared a preview for your selected address. Please confirm."),
    ])

    with get_session_factory()() as db:
        res = await AgentService(
            db, groq_client=fake_groq, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message=f"Order from {rest.name}"),
        )
        assert any(t.tool_name == "place_order" and t.status == "blocked" for t in res.tool_trace)
        assert res.pending_action is not None

    # No order placed without explicit user confirmation
    assert httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []


@pytest.mark.anyio
async def test_agent_enforces_allergen_diet_closed_and_conversation_isolation(
    agent_live_server: str,
) -> None:
    with get_session_factory()() as db:
        nonveg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(True), Dish.veg_type == "nonveg")
        )
        closed_dish = db.scalar(select(Dish).join(Restaurant).where(Restaurant.is_open.is_(False)))
        assert nonveg_dish and closed_dish

    tok1 = issue_token(agent_live_server, diet="veg", allergens=["peanut"], budget=1000)
    tok2 = issue_token(agent_live_server, diet="veg", allergens=[], budget=1000)

    # Veg user trying to add nonveg + closed dish via agent -> both rejected by MCP
    fake_groq = FakeGroqClient([
        make_tool_response([
            ("tc1", "add_to_cart", {"dish_id": nonveg_dish.id, "quantity": 1}),
            ("tc2", "add_to_cart", {"dish_id": closed_dish.id, "quantity": 1}),
        ]),
        make_text_response("Those items are blocked by your vegetarian profile and restaurant status."),
    ])
    with get_session_factory()() as db:
        r1 = await AgentService(
            db, groq_client=fake_groq, mcp_server_url=f"{agent_live_server}/mcp"
        ).chat(user=_user(db, agent_live_server, tok1), bearer_token=tok1, payload=AgentChatRequest(message="order"))
        assert all(t.status == "error" for t in r1.tool_trace)

    # User 2 cannot access User 1's conversation_id
    with get_session_factory()() as db:
        with pytest.raises(HTTPException) as exc:
            await AgentService(
                db, groq_client=FakeGroqClient([]), mcp_server_url=f"{agent_live_server}/mcp"
            ).chat(
                user=_user(db, agent_live_server, tok2),
                bearer_token=tok2,
                payload=AgentChatRequest(message="hi", conversation_id=r1.conversation_id),
            )
        assert exc.value.status_code == 404


@pytest.mark.anyio
@pytest.mark.skipif(
    not (get_settings().groq_api_key or os.getenv("GROQ_API_KEY"))
    or (get_settings().groq_api_key or os.getenv("GROQ_API_KEY")) == "CHANGE_ME",
    reason="Live GROQ_API_KEY not configured in .env or environment.",
)
async def test_live_groq_smoke_test(agent_live_server: str) -> None:
    tok = issue_token(agent_live_server, diet="veg", city="Bengaluru", budget=500)
    with get_session_factory()() as db:
        res = await AgentService(db, mcp_server_url=f"{agent_live_server}/mcp").chat(
            user=_user(db, agent_live_server, tok),
            bearer_token=tok,
            payload=AgentChatRequest(message="Find open South Indian restaurants in Bengaluru and list one."),
        )
        assert res.reply
        assert any(t.tool_name in ("search_restaurants", "get_menu") and t.status == "ok" for t in res.tool_trace)
    # Search/menu request must never place an order
    assert httpx.get(f"{agent_live_server}/api/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []
