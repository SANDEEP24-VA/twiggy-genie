"""Request-scoped Streamable HTTP MCP client using official mcp==2.4.1 SDK."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Any

import httpx2
from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamable_http_client

ALLOWED_MCP_TOOLS = frozenset(
    {
        "search_restaurants",
        "get_menu",
        "add_to_cart",
        "view_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
    }
)


@dataclass(frozen=True)
class McpToolResult:
    tool_name: str
    is_error: bool
    data: dict[str, Any]
    summary: str


def redact_sensitive_fields(payload: Any) -> Any:
    """Recursively redact confirmation_id and token fields before logging or returning traces."""
    if isinstance(payload, dict):
        out: dict[str, Any] = {}
        for k, v in payload.items():
            if k in ("confirmation_id", "token", "access_token", "authorization", "api_key"):
                out[k] = "[REDACTED]"
            else:
                out[k] = redact_sensitive_fields(v)
        return out
    if isinstance(payload, list):
        return [redact_sensitive_fields(i) for i in payload]
    return payload


def mcp_tools_to_groq_definitions(tools: list[Any]) -> list[dict[str, Any]]:
    """Convert MCP Tool objects (from list_tools) into Groq OpenAI-compatible function specs."""
    defs: list[dict[str, Any]] = []
    for tool in tools:
        if tool.name not in ALLOWED_MCP_TOOLS:
            continue
        schema = dict(tool.input_schema or {"type": "object", "properties": {}})
        # Groq/OpenAI tool schemas expect 'type': 'object' and 'properties'
        schema.setdefault("type", "object")
        schema.setdefault("properties", {})
        defs.append(
            {
                "type": "function",
                "function": {
                    "name": tool.name,
                    "description": tool.description or f"Call {tool.name}",
                    "parameters": schema,
                },
            }
        )
    return defs


class McpClientService:
    """Request/user-scoped Streamable HTTP client connecting to /mcp."""

    def __init__(self, mcp_server_url: str, bearer_token: str, timeout_seconds: float = 15.0) -> None:
        if not bearer_token:
            raise ValueError("Bearer token is required for MCP client.")
        self._url = mcp_server_url
        self._bearer_token = bearer_token
        self._timeout = timeout_seconds

    @asynccontextmanager
    async def session(self):
        async with httpx2.AsyncClient(
            headers={"Authorization": f"Bearer {self._bearer_token}"},
            timeout=self._timeout,
        ) as http_client:
            async with streamable_http_client(self._url, http_client=http_client) as (
                read_stream,
                write_stream,
            ):
                async with ClientSession(read_stream, write_stream) as client_session:
                    await client_session.initialize()
                    yield client_session

    async def list_allowed_tools(self, client_session: ClientSession) -> list[Any]:
        res = await client_session.list_tools()
        return [t for t in res.tools if t.name in ALLOWED_MCP_TOOLS]

    async def call_tool(
        self,
        client_session: ClientSession,
        tool_name: str,
        arguments: dict[str, Any] | None = None,
    ) -> McpToolResult:
        if tool_name not in ALLOWED_MCP_TOOLS:
            return McpToolResult(
                tool_name=tool_name,
                is_error=True,
                data={"error": "forbidden_tool", "message": f"Tool '{tool_name}' is not allowed."},
                summary=f"Blocked disallowed tool '{tool_name}'.",
            )
        if arguments is not None and not isinstance(arguments, dict):
            return McpToolResult(
                tool_name=tool_name,
                is_error=True,
                data={"error": "validation_error", "message": "Tool arguments must be a JSON object."},
                summary=f"Invalid arguments for '{tool_name}'.",
            )
        args = dict(arguments or {})
        # Never forward caller/LLM-supplied user_id
        args.pop("user_id", None)

        raw = await client_session.call_tool(tool_name, args)
        structured = raw.structured_content
        if structured is None and raw.content:
            text_parts = [getattr(c, "text", "") for c in raw.content if getattr(c, "text", None)]
            joined = "\n".join(text_parts).strip()
            try:
                structured = json.loads(joined)
            except Exception:
                structured = {"message": joined}
        data = structured if isinstance(structured, dict) else {"result": structured}
        if raw.is_error:
            msg = data.get("message") or data.get("error") or "Tool execution failed."
            return McpToolResult(
                tool_name=tool_name,
                is_error=True,
                data=data,
                summary=f"{tool_name} failed: {msg}",
            )
        return McpToolResult(
            tool_name=tool_name,
            is_error=False,
            data=data,
            summary=f"{tool_name} succeeded.",
        )
