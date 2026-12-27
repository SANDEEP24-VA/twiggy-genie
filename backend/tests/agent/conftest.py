"""Shared fixtures and deterministic FakeGroqClient for M5 agent tests."""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import time
from dataclasses import dataclass, field
from typing import Any

import httpx
import pytest

from backend.app.database.config import get_settings


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture(scope="session")
def agent_live_server() -> str:
    """Start a real Uvicorn server on 127.0.0.1 exposing /api/* and /mcp."""
    if not get_settings().database_url.startswith("postgresql"):
        pytest.skip("PostgreSQL DATABASE_URL required for live /mcp agent tests.")

    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    env = os.environ.copy()
    env["MCP_SERVER_URL"] = f"{base_url}/mcp"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", str(port)],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        ready = False
        for _ in range(40):
            try:
                r = httpx.get(f"{base_url}/health", timeout=2.0)
                if r.status_code == 200:
                    ready = True
                    break
            except Exception:
                time.sleep(0.25)
        if not ready:
            raise RuntimeError("Live Uvicorn server failed to start for agent tests.")
        yield base_url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def issue_token(
    base_url: str,
    *,
    diet: str = "veg",
    allergens: list[str] | None = None,
    city: str = "Bengaluru",
    budget: int = 1500,
) -> str:
    resp = httpx.post(
        f"{base_url}/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
        timeout=5.0,
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]


@dataclass
class FakeFunction:
    name: str
    arguments: str


@dataclass
class FakeToolCall:
    id: str
    function: FakeFunction


@dataclass
class FakeMessage:
    content: str | None = None
    tool_calls: list[FakeToolCall] = field(default_factory=list)


@dataclass
class FakeChoice:
    message: FakeMessage


@dataclass
class FakeCompletion:
    choices: list[FakeChoice]


def make_tool_response(calls: list[tuple[str, str, dict[str, Any] | str]]) -> FakeCompletion:
    tc_objs = []
    for call_id, name, args in calls:
        raw_args = args if isinstance(args, str) else json.dumps(args)
        tc_objs.append(FakeToolCall(id=call_id, function=FakeFunction(name=name, arguments=raw_args)))
    return FakeCompletion(choices=[FakeChoice(message=FakeMessage(content="", tool_calls=tc_objs))])


def make_text_response(text: str) -> FakeCompletion:
    return FakeCompletion(choices=[FakeChoice(message=FakeMessage(content=text, tool_calls=[]))])


class FakeGroqClient:
    """Deterministic scripted Groq client recording received messages & tool schemas."""

    def __init__(self, responses: list[FakeCompletion | Exception]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    async def create_completion(
        self,
        *,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
    ) -> FakeCompletion:
        self.calls.append({"messages": list(messages), "tools": list(tools)})
        if not self._responses:
            return make_text_response("Done.")
        nxt = self._responses.pop(0)
        if isinstance(nxt, Exception):
            raise nxt
        return nxt
