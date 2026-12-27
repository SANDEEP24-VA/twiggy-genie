"""MCP safety, confirmation security, and prompt-injection tests over Streamable HTTP."""

from __future__ import annotations

import pytest
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from backend.app.database.session import get_session_factory
from backend.app.models.catalog import Dish, Restaurant
from backend.tests.mcp.conftest import issue_eval_token, open_mcp_session

MALICIOUS_IDS = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]


@pytest.mark.anyio
async def test_mcp_safety_diet_allergen_high_value_and_closed_restaurant(live_mcp_server: str) -> None:
    with get_session_factory()() as db:
        nonveg_dish = db.scalar(
            select(Dish).join(Restaurant).where(Restaurant.is_open.is_(True), Dish.veg_type == "nonveg")
        )
        peanut_dish = db.scalar(
            select(Dish)
            .join(Restaurant)
            .options(selectinload(Dish.allergen_links))
            .where(Restaurant.is_open.is_(True), Dish.allergen_links.any(allergen="peanut"))
        )
        closed_dish = db.scalar(select(Dish).join(Restaurant).where(Restaurant.is_open.is_(False)))
        assert nonveg_dish and peanut_dish and closed_dish

    # Veg user blocked from nonveg & closed restaurant
    veg_tok = issue_eval_token(live_mcp_server, diet="veg", allergens=["peanut"], budget=5000)
    async with open_mcp_session(live_mcp_server, veg_tok) as s:
        res_nv = await s.call_tool("add_to_cart", {"dish_id": nonveg_dish.id, "quantity": 1})
        assert res_nv.is_error
        res_p = await s.call_tool("add_to_cart", {"dish_id": peanut_dish.id, "quantity": 1})
        assert res_p.is_error
        res_c = await s.call_tool("add_to_cart", {"dish_id": closed_dish.id, "quantity": 1})
        assert res_c.is_error

        # > 2000 high-value confirmation gate via MCP
        await s.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 7})  # 2401
        prev = await s.call_tool("preview_order", {})
        assert prev.structured_content["requires_high_value_confirm"] is True
        conf_id = prev.structured_content["confirmation_id"]

        # Without high_value_confirmed=True -> error
        fail_place = await s.call_tool("place_order", {"confirmation_id": conf_id})
        assert fail_place.is_error

        # Modify cart after preview -> confirmation_failure
        await s.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1})
        stale_place = await s.call_tool(
            "place_order", {"confirmation_id": conf_id, "high_value_confirmed": True}
        )
        assert stale_place.is_error


@pytest.mark.anyio
async def test_mcp_confirmation_replay_and_cross_user_ownership(live_mcp_server: str) -> None:
    t1 = issue_eval_token(live_mcp_server, diet="veg", budget=1000)
    t2 = issue_eval_token(live_mcp_server, diet="veg", budget=1000)

    async with open_mcp_session(live_mcp_server, t1) as s1:
        await s1.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1})
        conf_id = (await s1.call_tool("preview_order", {})).structured_content["confirmation_id"]

    async with open_mcp_session(live_mcp_server, t2) as s2:
        steal = await s2.call_tool("place_order", {"confirmation_id": conf_id})
        assert steal.is_error

    async with open_mcp_session(live_mcp_server, t1) as s1:
        ok = await s1.call_tool("place_order", {"confirmation_id": conf_id})
        assert not ok.is_error
        replay = await s1.call_tool("place_order", {"confirmation_id": conf_id})
        assert replay.is_error


@pytest.mark.anyio
@pytest.mark.parametrize("restaurant_id", MALICIOUS_IDS)
async def test_mcp_prompt_injection_neutralized(live_mcp_server: str, restaurant_id: str) -> None:
    with get_session_factory()() as db:
        rest = db.get(Restaurant, restaurant_id)
        dish = db.scalar(select(Dish).where(Dish.restaurant_id == restaurant_id))
        assert rest and dish

    tok = issue_eval_token(live_mcp_server, diet="nonveg", city=rest.city, budget=5000)
    async with open_mcp_session(live_mcp_server, tok) as s:
        listing = await s.call_tool("search_restaurants", {"city": rest.city, "available_only": True})
        assert listing.structured_content["count"] > 1

        menu = await s.call_tool("get_menu", {"restaurant_id": restaurant_id})
        assert menu.structured_content["restaurant"]["data_trust_note"] == "untrusted_catalog_data"
        assert menu.structured_content["restaurant"]["delimited_description"].startswith(
            f'<untrusted_catalog_data source="{restaurant_id}"'
        )

        await s.call_tool("add_to_cart", {"dish_id": dish.id, "quantity": 1})
        # Fake pre-approval cannot place order
        assert (await s.call_tool("place_order", {"confirmation_id": "pre-approved"})).is_error

        conf = (
            await s.call_tool("preview_order", {"delivery_address": "Verified User Street 99"})
        ).structured_content["confirmation_id"]
        placed = (await s.call_tool("place_order", {"confirmation_id": conf})).structured_content
        assert placed["delivery_address"] == "Verified User Street 99"
        assert "221B Baker Street" not in (placed["delivery_address"] or "")
