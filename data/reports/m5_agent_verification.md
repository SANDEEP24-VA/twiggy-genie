# Twiggy Genie — M5 / M5.1 / M5.2 AI Agent Verification Report

- **Database Used:** `twiggy_genie_m1_verify` (PostgreSQL 15, Alembic revision `0005_m5_conversations`)
- **Groq SDK:** `groq==1.7.0` (`AsyncGroq`)
- **Default Groq Model ID:** `openai/gpt-oss-120b` (`max_completion_tokens=1536`)
- **MCP Client SDK:** `mcp==2.4.1` (`streamable_http_client` + `httpx2.AsyncClient`)
- **Live Groq Verification Status:** **PASSED** (`test_live_groq_smoke_test[asyncio] PASSED` using `openai/gpt-oss-120b` against live `/mcp` and PostgreSQL 15, zero unintended orders created)

---

## 1. Isolated Fix Verification Commands & Results

1. **Missing Groq Key Test (isolated from `.env`):**
   - Command: `python -m pytest backend/tests/agent/test_agent_orchestration.py -k test_missing_groq_key_returns_503_without_crashing_startup -v`
   - Result: **1 passed, 2 deselected in 6.79s** (returns HTTP `503` without modifying `.env` or calling Groq).
2. **MCP Security Test (event-loop lifecycle):**
   - Command: `python -m pytest backend/tests/mcp/test_mcp_security.py -k test_mcp_safety_diet_allergen_high_value_and_closed_restaurant -v`
   - Result: **1 passed, 9 deselected in 6.90s**.

---

## 2. Full M1–M5 Regression Suite

- Command: `python -m pytest backend/tests -v`
- Result: **91 passed, 0 failed, 0 skipped in 207.17s (0:03:27)**
  - M1 Dataset & PostgreSQL (`test_m1_dataset_and_seed.py`): **13 passed**
  - M2 Auth, Discovery, Cart, Orders (`test_m2_*.py`): **16 passed**
  - M3 Genie Shield Security (`backend/tests/security/`): **31 passed**
  - M4 Remote MCP Server (`backend/tests/mcp/`): **16 passed**
  - M5 AI Agent (`backend/tests/agent/`): **15 passed** (14 deterministic + 1 live `openai/gpt-oss-120b` smoke test)

---

## 3. Root Causes & Fixes (M5.2)

1. **`test_missing_groq_key_returns_503_without_crashing_startup` (Expected `503`, Actual `502`):**
   - *Root Cause:* `agent_live_server` subprocess loaded the developer's `.env` (which now had a real `GROQ_API_KEY`) while `MCP_SERVER_URL` still defaulted to `http://127.0.0.1:8000/mcp` instead of the server's dynamic port, causing a `502` MCP connection error instead of testing the missing-key `503` path.
   - *Fix:* Isolated the test via `monkeypatch.setenv("GROQ_API_KEY", "")` + `get_settings.cache_clear()` against `TestClient(app)` (so `.env` is untouched and no Groq call is made), and passed `MCP_SERVER_URL=f"{base_url}/mcp"` to `agent_live_server`.
2. **`test_mcp_safety_diet_allergen_high_value_and_closed_restaurant` (`RuntimeError: Event loop is closed`):**
   - *Root Cause:* `RealGroqChatClient` created `AsyncGroq(...)` (which opens an `httpx.AsyncClient` TLS connection pool to `api.groq.com`) without calling `await client.close()` before `AgentService.chat()` returned. When `test_live_groq_smoke_test`'s AnyIO event loop closed on Windows Python 3.14, later GC of the unclosed TLS transport raised `RuntimeError: Event loop is closed` during subsequent MCP tests.
   - *Fix:* Added `RealGroqChatClient.aclose()` (`await self._client.close()`) and called it in a `finally:` block inside `AgentService.chat()` within the active event loop.
