"""Typed input/output schema tests for the eight required MCP tools."""

from __future__ import annotations

import pytest

from backend.tests.mcp.conftest import issue_eval_token, open_mcp_session


@pytest.mark.anyio
async def test_all_eight_tool_schemas_valid_and_no_user_id_param(live_mcp_server: str) -> None:
    token = issue_eval_token(live_mcp_server)
    async with open_mcp_session(live_mcp_server, token) as session:
        tools = {t.name: t for t in (await session.list_tools()).tools}
        assert len(tools) == 8

        for name, tool in tools.items():
            assert tool.description
            assert isinstance(tool.input_schema, dict)
            props = tool.input_schema.get("properties", {})
            assert "user_id" not in props, f"Tool {name} must not expose user_id"
            assert tool.output_schema is not None, f"Tool {name} must have typed output_schema"

        assert "restaurant_id" in tools["get_menu"].input_schema["required"]
        assert "dish_id" in tools["add_to_cart"].input_schema["required"]
        assert "confirmation_id" in tools["place_order"].input_schema["required"]
        assert "order_id" in tools["track_order"].input_schema["required"]
        assert "order_id" in tools["cancel_order"].input_schema["required"]
