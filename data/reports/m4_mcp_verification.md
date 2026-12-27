# Twiggy Genie — M4 Remote MCP Server Verification Report

- **SDK & Pinned Version:** Official Python MCP SDK `mcp==2.4.1` (pinned in `backend/requirements.txt`)
- **Transport:** Streamable HTTP mounted at exact `/mcp` (`streamable_http_path="/mcp"`)
- **PostgreSQL Verification Database:** `twiggy_genie_m1_verify` (PostgreSQL 15)
- **Overall Result:** **PASS** (`76 passed in 93.88s` across M1 + M2 + M3 + M4)

---

## 1. MCP Transport & Authentication Design
- **Integration:** `MCPServer.streamable_http_app(...)` mounted in `backend/app/main.py` with `mcp_server.session_manager.run()` managed inside FastAPI `lifespan`.
- **DNS Rebinding Protection:** `TransportSecuritySettings(enable_dns_rebinding_protection=True)` validating `Host` and `Origin` against configurable `MCP_ALLOWED_HOSTS` and `MCP_ALLOWED_ORIGINS`.
- **Bearer Auth:** `TwiggyTokenVerifier(TokenVerifier)` hashes `Authorization: Bearer <token>` with SHA-256 (`hash_token()`), validates against PostgreSQL `auth_tokens` (existence, `revoked_at IS NULL`, `expires_at > utcnow()`, `user.is_active`), and returns `AccessToken(subject=user.id, scopes=["mcp:tools"])`.
- **Concurrency & Session Safety:** Synchronous DB/service calls run via `anyio.to_thread.run_sync()` with request-scoped SQLAlchemy sessions and `ContextVar`-backed `get_access_token()`.

## 2. Registered Eight Tools & Typed Schemas
All 8 required tools are registered with typed Pydantic input/output schemas (`input_schema` and `output_schema`), zero `user_id` parameters, and direct delegation to M2/M3 services:
1. `search_restaurants` → `SearchRestaurantsOutput`
2. `get_menu` → `GetMenuOutput`
3. `add_to_cart` → `CartOutput`
4. `view_cart` → `CartOutput`
5. `preview_order` → `PreviewOrderOutput`
6. `place_order` → `OrderOutput`
7. `track_order` → `OrderOutput`
8. `cancel_order` → `OrderOutput`

## 3. Test Execution & External SDK Client Evidence
Command: `python -m pytest backend/tests -v`
- **Total:** **76 passed in 93.88s** (`0` failed, `0` skipped)
  - `backend/tests/mcp/test_mcp_server.py` (2 passed): `/health` public, `/mcp/mcp` rejected, `initialize` & `tools/list` return exact 8 tools.
  - `backend/tests/mcp/test_mcp_auth.py` (2 passed): Missing/invalid/expired/revoked tokens return HTTP `401`; two concurrent independent users remain isolated.
  - `backend/tests/mcp/test_mcp_tool_schemas.py` (1 passed): All 8 tools have valid `input_schema`, `output_schema`, and no `user_id` parameter.
  - `backend/tests/mcp/test_mcp_end_to_end.py` (1 passed): Official Python MCP SDK `streamable_http_client` + `httpx2.AsyncClient` executed all 8 tools end-to-end (`search_restaurants` → `get_menu("R001")` → `add_to_cart("D0001", 2)` → `view_cart` → `preview_order` → `place_order` → `track_order` → `cancel_order`).
  - `backend/tests/mcp/test_mcp_security.py` (10 passed): Dietary/allergen/closed-restaurant blocks, `> ₹2,000` high-value gate, stale cart rejection, confirmation replay & cross-user theft blocked, and all 8 prompt-injection restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) neutralized.
  - M1 + M2 + M3 suites: 60 passed.

## 4. Files Created & Modified
- **Created:** `docs/MCP_ARCHITECTURE.md`, `backend/app/mcp/__init__.py`, `backend/app/mcp/auth.py`, `backend/app/mcp/schemas.py`, `backend/app/mcp/server.py`, `backend/tests/mcp/conftest.py`, `backend/tests/mcp/test_mcp_server.py`, `backend/tests/mcp/test_mcp_auth.py`, `backend/tests/mcp/test_mcp_tool_schemas.py`, `backend/tests/mcp/test_mcp_end_to_end.py`, `backend/tests/mcp/test_mcp_security.py`, `data/reports/m4_mcp_verification.md`.
- **Modified:** `backend/requirements.txt`, `backend/app/database/config.py`, `backend/app/main.py`, `README.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE.md`.

## 5. Startup & MCP Inspector Instructions
```powershell
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```
1. Obtain a token via `POST http://127.0.0.1:8000/api/eval/token`.
2. Run `npx @modelcontextprotocol/inspector`, select **Streamable HTTP**, set URL to `http://127.0.0.1:8000/mcp`, and set header `Authorization: Bearer <TEST_TOKEN>`.

## 6. Known Limitations
- Interactive browser/GUI launch of `npx @modelcontextprotocol/inspector` was not run in this headless CLI session; Streamable HTTP protocol compliance was verified end-to-end using the official Python MCP SDK v2 `streamable_http_client` against a live Uvicorn server.
- Groq AI orchestration (M5) and Next.js frontend have not been started yet.
