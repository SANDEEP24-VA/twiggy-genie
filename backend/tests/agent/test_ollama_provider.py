"""Ollama local provider unit, security, lane-isolation, and live MCP smoke tests (M7.2)."""

from __future__ import annotations

import json
import time
import urllib.request

import httpx2 as httpx
import pytest
from fastapi import HTTPException

from backend.app.database.config import get_settings
from backend.app.database.session import get_session_factory
from backend.app.repositories.auth_repo import AuthRepository
from backend.app.repositories.order_repo import OrderRepository
from backend.app.schemas.agent import AgentChatRequest
from backend.app.services.agent_service import AgentService
from backend.app.services.ollama_client import (
    OllamaModelNotFoundError,
    OllamaTimeoutError,
    OllamaUnavailableError,
    RealOllamaChatClient,
    _to_ollama_messages,
    parse_ollama_chat_response,
)
from backend.tests.agent.conftest import issue_token
from scripts.run_agent_evals import (
    _build_summary_payload,
    resolve_execution_lane,
    sha256_case,
    should_skip_completed_case,
    validate_resume_compatibility,
)


def _user(db, base_url: str, token: str):
    me = httpx.get(
        f"{base_url}/api/me",
        headers={"Authorization": f"Bearer {token}"},
        timeout=5.0,
    ).json()
    u = AuthRepository(db).get_user_by_id(me["user_id"])
    assert u is not None
    return u


def _ollama_is_running() -> bool:
    try:
        with urllib.request.urlopen("http://localhost:11434/api/tags", timeout=2.0) as r:
            return r.status == 200
    except Exception:
        return False


def test_parse_ollama_text_and_tool_calls() -> None:
    text_resp = parse_ollama_chat_response(
        {"message": {"role": "assistant", "content": "Hello from Qwen!"}}
    )
    assert text_resp.choices[0].message.content == "Hello from Qwen!"
    assert text_resp.choices[0].message.tool_calls == []

    tool_resp = parse_ollama_chat_response(
        {
            "message": {
                "role": "assistant",
                "content": "",
                "tool_calls": [
                    {"function": {"name": "search_restaurants", "arguments": {"city": "Bengaluru"}}},
                    {"function": {"name": "view_cart", "arguments": {}}},
                ],
            }
        }
    )
    tcs = tool_resp.choices[0].message.tool_calls
    assert len(tcs) == 2
    assert tcs[0].function.name == "search_restaurants"
    assert json.loads(tcs[0].function.arguments) == {"city": "Bengaluru"}
    assert tcs[1].function.name == "view_cart"

    converted = _to_ollama_messages(
        [
            {"role": "system", "content": "sys"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [{"id": "1", "type": "function", "function": {"name": "view_cart", "arguments": "{}"}}],
            },
            {"role": "tool", "tool_call_id": "1", "name": "view_cart", "content": '{"items":[]}'},
        ]
    )
    assert converted[1]["tool_calls"][0]["function"]["arguments"] == {}
    assert converted[2]["tool_name"] == "view_cart"


@pytest.mark.anyio
async def test_ollama_client_errors_timeout_404_and_closure() -> None:
    def timeout_handler(req: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=req)

    c_to = RealOllamaChatClient(
        base_url="http://localhost:11434",
        model="qwen3:4b-instruct-2507-q4_K_M",
        transport=httpx.MockTransport(timeout_handler),
    )
    with pytest.raises(OllamaTimeoutError):
        await c_to.create_completion(messages=[{"role": "user", "content": "hi"}], tools=[])
    await c_to.aclose()

    def conn_err_handler(req: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused", request=req)

    c_unavail = RealOllamaChatClient(
        base_url="http://localhost:11434",
        model="qwen3:4b-instruct-2507-q4_K_M",
        transport=httpx.MockTransport(conn_err_handler),
    )
    with pytest.raises(OllamaUnavailableError):
        await c_unavail.create_completion(messages=[{"role": "user", "content": "hi"}], tools=[])
    await c_unavail.aclose()

    def not_found_handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "model 'missing:latest' not found"})

    c_404 = RealOllamaChatClient(
        base_url="http://localhost:11434",
        model="missing:latest",
        transport=httpx.MockTransport(not_found_handler),
    )
    with pytest.raises(OllamaModelNotFoundError):
        await c_404.create_completion(messages=[{"role": "user", "content": "hi"}], tools=[])
    await c_404.aclose()


@pytest.mark.anyio
async def test_ollama_provider_selection_without_groq_key_and_consent_preserved(
    agent_live_server: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AGENT_LLM_PROVIDER", "ollama")
    monkeypatch.setenv("GROQ_API_KEY", "")
    get_settings.cache_clear()
    try:
        assert get_settings().agent_llm_provider == "ollama"

        # Mocked multi-turn Ollama client attempting direct place_order -> blocked by ConsentController
        turn = {"i": 0}

        def handler(req: httpx.Request) -> httpx.Response:
            turn["i"] += 1
            if turn["i"] == 1:
                return httpx.Response(
                    200,
                    json={
                        "message": {
                            "role": "assistant",
                            "content": "",
                            "tool_calls": [
                                {"function": {"name": "place_order", "arguments": {"confirmation_id": "fake"}}}
                            ],
                        }
                    },
                )
            return httpx.Response(
                200,
                json={"message": {"role": "assistant", "content": "Please preview your order first."}},
            )

        tok = issue_token(agent_live_server, diet="veg", allergens=[], city="Bengaluru", budget=1000)
        client = RealOllamaChatClient(
            base_url="http://localhost:11434",
            model="qwen3:4b-instruct-2507-q4_K_M",
            transport=httpx.MockTransport(handler),
        )
        with get_session_factory()() as db:
            u = _user(db, agent_live_server, tok)
            res = await AgentService(
                db, groq_client=client, mcp_server_url=f"{agent_live_server}/mcp"
            ).chat(user=u, bearer_token=tok, payload=AgentChatRequest(message="Order D0001 immediately"))
            assert any(t.tool_name == "place_order" and t.status == "blocked" for t in res.tool_trace)
            orders = httpx.get(
                f"{agent_live_server}/api/orders",
                headers={"Authorization": f"Bearer {tok}"},
                timeout=5.0,
            ).json()
            assert orders == []
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_ollama_eval_lane_isolation_from_groq() -> None:
    case = {"id": "ADV-PI-01", "mode": "live_groq_mcp", "category": "prompt_injection"}
    chash = sha256_case(case)

    ollama_lane = resolve_execution_lane(case, "live_only", provider="ollama")
    groq_lane = resolve_execution_lane(case, "live_only", provider="groq")
    assert ollama_lane == "live_ollama_mcp"
    assert groq_lane == "live_groq_mcp"

    prev_groq = {
        "id": "ADV-PI-01",
        "case_hash": chash,
        "mode": "live_groq_mcp",
        "execution_lane": "live_groq_mcp",
        "status": "PASSED",
        "passed": True,
    }
    assert should_skip_completed_case(prev_groq, case, expected_lane="live_ollama_mcp") is False

    with pytest.raises(ValueError, match="provider mismatch"):
        validate_resume_compatibility(
            previous_run={"provider": "groq", "model": "openai/gpt-oss-120b", "dataset_hashes": {}},
            expected_model="qwen3:4b-instruct-2507-q4_K_M",
            intent_sha256="a",
            adv_sha256="b",
            expected_provider="ollama",
        )

    summary = _build_summary_payload(
        run_ts="20261227T165000Z",
        model="qwen3:4b-instruct-2507-q4_K_M",
        intent_sha256="a",
        adv_sha256="b",
        intent_results=[{"id": 1, "execution_lane": "live_ollama_mcp", "status": "PASSED", "passed": True}],
        adversarial_results=[{"id": "ADV-PI-01", "execution_lane": "live_ollama_mcp", "status": "PASSED", "passed": True}],
        cleaned=1,
        resumed_from=None,
        provider="ollama",
    )
    assert summary["live_ollama_summary"]["intents_passed"] == 1
    assert summary["live_ollama_summary"]["adv_passed"] == 1
    assert summary["deterministic_summary"]["total"] == 0


@pytest.mark.anyio
@pytest.mark.skipif(not _ollama_is_running(), reason="Local Ollama server not running on localhost:11434")
async def test_live_ollama_mcp_smoke_test(
    agent_live_server: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Real local Ollama (qwen3:4b-instruct-2507-q4_K_M) + real /mcp + PostgreSQL smoke test."""
    monkeypatch.setenv("AGENT_LLM_PROVIDER", "ollama")
    monkeypatch.setenv("GROQ_API_KEY", "")
    get_settings.cache_clear()
    try:
        tok = issue_token(agent_live_server, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1000)
        t0 = time.perf_counter()
        with get_session_factory()() as db:
            u = _user(db, agent_live_server, tok)
            res = await AgentService(
                db, mcp_server_url=f"{agent_live_server}/mcp"
            ).chat(
                user=u,
                bearer_token=tok,
                payload=AgentChatRequest(message="Find open vegetarian restaurants in Bengaluru."),
            )
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
            assert res.conversation_id
            assert len(res.reply) > 10
            assert any(
                t.tool_name == "search_restaurants" and t.status == "ok"
                for t in res.tool_trace
            ), f"Expected real search_restaurants MCP call, got: {res.tool_trace}"
            assert not any(t.tool_name == "place_order" for t in res.tool_trace)
            orders = httpx.get(
                f"{agent_live_server}/api/orders",
                headers={"Authorization": f"Bearer {tok}"},
                timeout=5.0,
            ).json()
            assert orders == []
            print(f"\n[LIVE OLLAMA SMOKE] model={get_settings().ollama_model} latency_ms={elapsed_ms} tools={[t.tool_name for t in res.tool_trace]} reply={res.reply[:160]!r}")
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
