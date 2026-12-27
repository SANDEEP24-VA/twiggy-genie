# TWIGGY GENIE — MCP Server Architecture (M4)

## 1. SDK Selection & Pinned Version
- **SDK:** Official Python MCP SDK (`mcp==2.4.1`, pinned in `backend/requirements.txt`).
- **APIs Used:** `mcp.server.mcpserver.MCPServer`, `mcp.server.auth.provider.TokenVerifier`, `mcp.server.auth.provider.AccessToken`, `mcp.server.auth.settings.AuthSettings`, `mcp.server.auth.middleware.auth_context.get_access_token`, `mcp.server.transport_security.TransportSecuritySettings`, and `mcp.client.streamable_http.streamable_http_client`.

## 2. Transport & FastAPI Integration
- **Endpoint:** Exactly `/mcp` (Streamable HTTP transport, `streamable_http_path="/mcp"`).
- **Lifespan:** FastAPI's `lifespan` context manager runs `mcp_server.session_manager.run()` so Streamable HTTP sessions initialize and shut down cleanly.
- **Route Isolation:** All existing FastAPI routes (`/health`, `/api/auth/*`, `/api/eval/token`, `/api/restaurants*`, `/api/cart*`, `/api/orders*`) are registered on `app` before mounting `mcp_app` at `/`, ensuring `/mcp` is served without `307` redirects and `/health` remains public.
- **Host & Origin Security:** `TransportSecuritySettings` enables DNS rebinding protection (`allowed_hosts` and `allowed_origins` configurable via `Settings`).

## 3. Bearer Token Authentication (`TokenVerifier`)
1. Client sends `Authorization: Bearer <token>` (e.g., from `POST /api/eval/token` or `POST /api/auth/login`).
2. `TwiggyTokenVerifier.verify_token(token)` hashes the token with SHA-256 (`hash_token()`), queries `auth_tokens` in a threadpool, and validates `revoked_at IS NULL`, `expires_at > utcnow()`, and `user.is_active`.
3. Invalid, missing, expired, or revoked tokens return `None` → MCP bearer middleware responds with **HTTP 401**.
4. Valid tokens return `AccessToken(token=..., client_id=user.id, subject=user.id, scopes=["mcp:tools"], expires_at=...)`.

## 4. Request Context & Per-User Isolation
- User identity is stored per-request in the SDK's `auth_context_var` (`ContextVar`) and retrieved via `get_access_token().subject`.
- There is **no** global `current_user`, **no** mutable shared auth state, and **no** `user_id` parameter on any tool.

## 5. Database Session Handling & Commerce Integration
- Each tool invocation opens a fresh request-scoped `Session` via `get_session_factory()`, executes synchronous SQLAlchemy/commerce services (`CatalogService`, `CartService`, `OrderService`) off the event loop via `anyio.to_thread.run_sync()`, and closes the session in a `with` block.
- No commerce or Genie Shield logic is duplicated in MCP handlers.

## 6. Exact Eight Registered Tools
1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

## 7. Error Handling & Confirmation Flow
- `HTTPException` from `CartService` / `OrderService` / `CatalogService` is mapped to structured MCP error responses (`category`: `authentication_error`, `authorization_error`, `validation_error`, `dietary_violation`, `allergen_violation`, `budget_violation`, `confirmation_failure`, `closed_restaurant`, `not_found`, `server_error`) without leaking stack traces or DB credentials.
- `preview_order` returns a single-use, user-bound, cart-version-locked `confirmation_id` and `requires_high_value_confirm` flag (`> ₹2,000`); `place_order` enforces all M3 Genie Shield checks atomically.

## 8. Deployment Considerations
- Configure `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`, and `MCP_RESOURCE_URL` in `.env` for the deployed hostname while keeping `127.0.0.1` / `localhost` defaults for local development and MCP Inspector.
