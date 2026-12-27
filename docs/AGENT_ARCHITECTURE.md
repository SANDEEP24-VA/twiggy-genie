# TWIGGY GENIE — AI Agent Architecture (M5)

## 1. Overview
`AgentService` (`backend/app/services/agent_service.py`) coordinates multi-turn food ordering between:
- **Groq Async SDK (`groq==1.7.0`, `AsyncGroq`)** — Default model `openai/gpt-oss-120b` (configurable via `GROQ_MODEL`, `GROQ_TIMEOUT_SECONDS`, `GROQ_API_KEY`; uses `max_completion_tokens=1536`).
- **Real MCP Client (`McpClientService`, `mcp==2.4.1`)** — Connects per-request over Streamable HTTP to `MCP_SERVER_URL` (`/mcp`) forwarding the authenticated user's Bearer token.
- **Deterministic Consent Controller (`consent_controller.py`)** — Enforces order confirmation, `> ₹2,000` two-step approval, and explicit cancellation outside LLM control.
- **PostgreSQL Persistence (`conversations`, `conversation_messages`)** — User-owned durable multi-turn history and `pending_action` consent state.

## 2. Request & Security Flow
1. `POST /api/agent/chat` authenticates the caller via `get_bearer_and_user` (`Authorization: Bearer <token>`), returning `(user, raw_token)`.
2. `ConversationRepository.get_for_user(conversation_id, user.id)` enforces strict per-user ownership (`404` on mismatch).
3. **Pre-LLM Consent Check:** `evaluate_pending_order_consent()` checks if `conversation.pending_action` is awaiting user confirmation. Clear confirmation places the order via `/mcp` `place_order`; `> ₹2,000` orders require a separate second confirmation (`awaiting_high_value_confirm`).
4. **MCP Tool Discovery & Loop:** If no consent action short-circuits, `McpClientService` connects to `/mcp`, calls `list_tools()`, converts the 8 allowed schemas to Groq function definitions, and runs up to `AGENT_MAX_TOOL_STEPS` (default `8`) serial tool-calling turns.
5. **Redaction:** `confirmation_id` and tokens are redacted (`[REDACTED]`) from LLM tool results, `tool_trace`, `pending_action`, and assistant replies.

## 3. Local Ollama Provider (`AGENT_LLM_PROVIDER=ollama`, M7.2)
- **Client:** `RealOllamaChatClient` (`backend/app/services/ollama_client.py`) calls local Ollama `POST /api/chat` (`stream=false`, `options.num_ctx=4096`) via `httpx2.AsyncClient` without requiring `GROQ_API_KEY`.
- **Provider Selection:** Configured via `AGENT_LLM_PROVIDER` (`groq` default, or `ollama`). Never silently falls back between providers; returns HTTP `503` if Ollama or the configured model (`qwen3:4b-instruct-2507-q4_K_M`) is unavailable, and HTTP `504` on timeout.
- **Security & MCP:** Uses the exact same `McpClientService`, 8 allowed tools, `ConsentController`, and Genie Shield rules.
