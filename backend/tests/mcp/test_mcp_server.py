"""Protocol & endpoint tests for the Streamable HTTP /mcp server."""

from __future__ import annotations

import httpx
import pytest

from backend.tests.mcp.conftest import issue_eval_token, open_mcp_session


def test_health_remains_public_and_mcp_path_exact(live_mcp_server: str) -> None:
    health = httpx.get(f"{live_mcp_server}/health", timeout=5.0)
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # /mcp/mcp must not exist
    bad_path = httpx.post(f"{live_mcp_server}/mcp/mcp", json={}, timeout=5.0)
    assert bad_path.status_code in (401, 404)


@pytest.mark.anyio
async def test_mcp_initialize_and_tools_list(live_mcp_server: str) -> None:
    token = issue_eval_token(live_mcp_server)
    async with open_mcp_session(live_mcp_server, token) as session:
        result = await session.list_tools()
        names = [t.name for t in result.tools]
        assert len(names) == 8
        assert set(names) == {
            "search_restaurants",
            "get_menu",
            "add_to_cart",
            "view_cart",
            "preview_order",
            "place_order",
            "track_order",
            "cancel_order",
        }
