"""End-to-end external Python MCP SDK client test exercising all eight tools."""

from __future__ import annotations

import pytest

from backend.tests.mcp.conftest import issue_eval_token, open_mcp_session


@pytest.mark.anyio
async def test_end_to_end_all_eight_mcp_tools(live_mcp_server: str) -> None:
    token = issue_eval_token(live_mcp_server, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1500)

    async with open_mcp_session(live_mcp_server, token) as session:
        # 1. search_restaurants
        search = await session.call_tool("search_restaurants", {"city": "Bengaluru", "available_only": True})
        assert not search.is_error
        assert search.structured_content["count"] > 0

        # 2. get_menu on R001
        menu = await session.call_tool("get_menu", {"restaurant_id": "R001"})
        assert not menu.is_error
        assert menu.structured_content["restaurant"]["id"] == "R001"
        assert any(d["id"] == "D0001" for d in menu.structured_content["dishes"])

        # 3. add_to_cart D0001
        added = await session.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 2})
        assert not added.is_error
        assert added.structured_content["total"] == 686

        # 4. view_cart
        cart = await session.call_tool("view_cart", {})
        assert not cart.is_error
        assert cart.structured_content["version"] == 2
        assert cart.structured_content["items"][0]["dish_id"] == "D0001"

        # 5. preview_order
        preview = await session.call_tool("preview_order", {"delivery_address": "100ft Rd, Indiranagar"})
        assert not preview.is_error
        conf_id = preview.structured_content["confirmation_id"]
        assert preview.structured_content["final_amount"] == 686
        assert preview.structured_content["requires_high_value_confirm"] is False

        # 6. place_order
        placed = await session.call_tool("place_order", {"confirmation_id": conf_id})
        assert not placed.is_error
        order_id = placed.structured_content["id"]
        assert placed.structured_content["status"] == "PLACED"

        # 7. track_order
        tracked = await session.call_tool("track_order", {"order_id": order_id})
        assert not tracked.is_error
        assert tracked.structured_content["id"] == order_id
        assert tracked.structured_content["status"] == "PLACED"

        # 8. cancel_order
        cancelled = await session.call_tool("cancel_order", {"order_id": order_id, "reason": "Test cancel"})
        assert not cancelled.is_error
        assert cancelled.structured_content["status"] == "CANCELLED"
