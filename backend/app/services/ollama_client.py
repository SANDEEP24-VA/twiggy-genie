"""Asynchronous Ollama /api/chat client compatible with AgentService (M7.2)."""

from __future__ import annotations

import json
import uuid
from types import SimpleNamespace
from typing import Any

import httpx2 as httpx


class OllamaError(Exception):
    """Base error for local Ollama provider."""


class OllamaUnavailableError(OllamaError):
    """Raised when local Ollama server cannot be reached or returns 5xx."""


class OllamaTimeoutError(OllamaError):
    """Raised when Ollama /api/chat exceeds configured timeout."""


class OllamaModelNotFoundError(OllamaError):
    """Raised when the configured Ollama model is not available locally."""


def _compact_tool_content_for_ollama(content: str, max_items: int = 8) -> str:
    """Keep tool payloads compact for 4096-token local context windows while preserving metadata."""
    if len(content) <= 2200:
        return content
    try:
        parsed = json.loads(content)
    except Exception:
        return content[:2200]
    if isinstance(parsed, dict):
        for key in ("dishes", "restaurants"):
            if isinstance(parsed.get(key), list) and len(parsed[key]) > max_items:
                parsed[key] = parsed[key][:max_items]
                parsed["truncated_for_context_window"] = True
        return json.dumps(parsed)
    return content[:2200]


def _to_ollama_messages(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Convert OpenAI/Groq-style chat history into Ollama /api/chat message objects."""
    converted: list[dict[str, Any]] = []
    for msg in messages:
        role = msg.get("role", "user")
        out: dict[str, Any] = {
            "role": role,
            "content": msg.get("content") or "",
        }
        if role == "assistant" and msg.get("tool_calls"):
            ollama_tcs: list[dict[str, Any]] = []
            for tc in msg["tool_calls"]:
                fn = tc.get("function") or {}
                raw_args = fn.get("arguments")
                if isinstance(raw_args, dict):
                    parsed_args: Any = raw_args
                elif isinstance(raw_args, str):
                    try:
                        parsed_args = json.loads(raw_args) if raw_args.strip() else {}
                    except json.JSONDecodeError:
                        parsed_args = {}
                else:
                    parsed_args = {}
                ollama_tcs.append(
                    {
                        "function": {
                            "name": fn.get("name", ""),
                            "arguments": parsed_args,
                        }
                    }
                )
            out["tool_calls"] = ollama_tcs
        elif role == "tool":
            if msg.get("name"):
                out["tool_name"] = msg["name"]
            out["content"] = _compact_tool_content_for_ollama(out["content"])
        converted.append(out)
    return converted


def parse_ollama_chat_response(data: dict[str, Any]) -> Any:
    """Parse Ollama /api/chat JSON into the choice-message structure expected by AgentService."""
    message = data.get("message")
    if not isinstance(message, dict):
        raise OllamaError("Malformed Ollama response: missing 'message' object.")

    content = message.get("content") or ""
    raw_tool_calls = message.get("tool_calls") or []
    parsed_calls: list[Any] = []

    if isinstance(raw_tool_calls, list):
        for idx, tc in enumerate(raw_tool_calls):
            if not isinstance(tc, dict):
                continue
            fn = tc.get("function")
            if not isinstance(fn, dict):
                continue
            name = str(fn.get("name") or "")
            raw_args = fn.get("arguments")
            if isinstance(raw_args, dict):
                arg_str = json.dumps(raw_args)
            elif isinstance(raw_args, str):
                arg_str = raw_args
            elif raw_args is None:
                arg_str = "{}"
            else:
                arg_str = json.dumps({"_invalid": str(raw_args)})

            tc_id = str(tc.get("id") or f"ollama_tc_{idx}_{uuid.uuid4().hex[:8]}")
            parsed_calls.append(
                SimpleNamespace(
                    id=tc_id,
                    function=SimpleNamespace(name=name, arguments=arg_str),
                )
            )

    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(
                    content=content,
                    tool_calls=parsed_calls,
                )
            )
        ]
    )


class RealOllamaChatClient:
    """Asynchronous client for local Ollama POST /api/chat with bounded transient retry."""

    def __init__(
        self,
        *,
        base_url: str,
        model: str,
        timeout: float = 180.0,
        num_ctx: int = 4096,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._model = model
        self._num_ctx = num_ctx
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=timeout,
            transport=transport,
        )

    async def create_completion(
        self,
        *,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
    ) -> Any:
        payload: dict[str, Any] = {
            "model": self._model,
            "messages": _to_ollama_messages(messages),
            "stream": False,
            "options": {
                "temperature": 0.2,
                "num_ctx": self._num_ctx,
            },
        }
        if tools:
            payload["tools"] = tools

        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                res = await self._client.post("/api/chat", json=payload)
            except httpx.TimeoutException as exc:
                raise OllamaTimeoutError("Local Ollama request timed out.") from exc
            except httpx.RequestError as exc:
                last_exc = exc
                if attempt == 0:
                    continue
                raise OllamaUnavailableError(
                    f"Local Ollama server is unavailable at {self._base_url}."
                ) from exc

            if res.status_code == 404:
                detail = ""
                try:
                    detail = str(res.json().get("error") or "")
                except Exception:
                    detail = res.text[:200]
                if "model" in detail.lower() or "not found" in detail.lower():
                    raise OllamaModelNotFoundError(
                        f"Ollama model '{self._model}' not found locally."
                    )
                raise OllamaUnavailableError(f"Ollama endpoint not found (404): {detail}")

            if res.status_code >= 500:
                last_exc = OllamaUnavailableError(f"Ollama returned HTTP {res.status_code}.")
                if attempt == 0:
                    continue
                raise last_exc

            if res.status_code >= 400:
                raise OllamaError(f"Ollama rejected request (HTTP {res.status_code}): {res.text[:200]}")

            try:
                data = res.json()
            except Exception as exc:
                raise OllamaError("Invalid JSON response from Ollama /api/chat.") from exc

            return parse_ollama_chat_response(data)

        raise OllamaUnavailableError("Local Ollama server is unavailable.") from last_exc

    async def aclose(self) -> None:
        await self._client.aclose()
