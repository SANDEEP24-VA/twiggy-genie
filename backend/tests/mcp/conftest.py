"""Shared fixtures for genuine Streamable HTTP MCP tests against live FastAPI + PostgreSQL."""

from __future__ import annotations

import socket
import subprocess
import sys
import time
from contextlib import asynccontextmanager

import httpx
import httpx2
import pytest
from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamable_http_client

from backend.app.database.config import get_settings


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture(scope="session")
def live_mcp_server() -> str:
    """Start a real Uvicorn server on 127.0.0.1 exposing /api/* and /mcp."""
    if not get_settings().database_url.startswith("postgresql"):
        pytest.skip("PostgreSQL DATABASE_URL required for live /mcp HTTP tests.")

    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", str(port)],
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
            raise RuntimeError("Live MCP Uvicorn server failed to start.")
        yield base_url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def issue_eval_token(
    base_url: str,
    *,
    diet: str = "veg",
    allergens: list[str] | None = None,
    city: str = "Bengaluru",
    budget: int = 1000,
) -> str:
    resp = httpx.post(
        f"{base_url}/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
        timeout=5.0,
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]


@asynccontextmanager
async def open_mcp_session(base_url: str, token: str):
    """Connect official Python MCP SDK client over Streamable HTTP with Bearer auth."""
    async with httpx2.AsyncClient(
        headers={"Authorization": f"Bearer {token}"},
        timeout=15.0,
    ) as http_client:
        async with streamable_http_client(f"{base_url}/mcp", http_client=http_client) as (
            read_stream,
            write_stream,
        ):
            async with ClientSession(read_stream, write_stream) as session:
                await session.initialize()
                yield session
