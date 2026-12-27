# M6.4 Verification Report — Twiggy Genie AI Conversational Workspace

**Status:** PASSED  
**Date:** 2026-12-27  

## 1. Scope Implemented
- **Frontend Contracts & API Client:**
  - `frontend/src/types/api.ts`: Added `MCP_TOOL_NAMES`, `AgentChatRequest`, `ToolTraceEntry`, `PendingActionSummary`, and `AgentChatResponse` mirroring `backend/app/schemas/agent.py`.
  - `frontend/src/lib/api-client.ts`: Added `apiClient.chatWithAgent(payload)` calling `POST /api/proxy/agent/chat` (strictly `POST`-allowlisted in `frontend/src/lib/bff.ts`).
- **User-Isolated Session Persistence (`frontend/src/lib/genie-storage.ts`):**
  - Stores `{ userId, conversationId, messages, pendingAction }` in tab-scoped `sessionStorage` keyed by `tg_genie_chat_v1:<user_id>`.
  - Redacts `confirmation_id`, `token`, `access_token`, `authorization`, `api_key`, `groq_api_key`, `secret`, and `password` before rendering or persisting.
  - Clears stored transcripts on logout (`Navbar.tsx`) and isolates sessions across account switches via `<GenieChatSession key={profile.user_id} />`.
- **Conversational Workspace (`frontend/src/app/genie/page.tsx`):**
  - Brand header displaying user's active constraints (`city`, `diet`, `allergens`, `default_budget`), active `conversationId` prefix, and `New Conversation` reset button.
  - Plain-text message rendering (no `dangerouslySetInnerHTML`), timestamps, smart auto-scroll, ARIA `role="log" aria-live="polite"`, `Enter` to send / `Shift+Enter` newline, 2000-character limit, starter prompt chips, `401` session expiry handling, and `503` missing Groq key handling.
  - `frontend/src/components/genie/ToolActivityPanel.tsx`: Expandable MCP tool activity panel mapping all 8 MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with status badges (`OK`, `ERROR`, `BLOCKED`) and sanitized payloads.
  - `frontend/src/components/genie/PendingApprovalCard.tsx`: Driven exclusively by backend `pending_action`. Stage `awaiting_confirm` sends `"confirm order"` and Stage `awaiting_high_value_confirm` sends `"confirm high-value order"` through `/api/proxy/agent/chat`. Never calls `POST /api/orders` directly.
- **Navigation & Landing CTA:**
  - `frontend/src/components/layout/Navbar.tsx`: Added `Genie AI` (`/genie`) link for authenticated users and `clearGenieState()` on logout.
  - `frontend/src/app/page.tsx`: Added `Order with Genie AI` CTA linking to `/genie`.

## 2. Files Created & Modified
- Created:
  - `frontend/src/lib/genie-storage.ts`
  - `frontend/src/components/genie/ToolActivityPanel.tsx`
  - `frontend/src/components/genie/PendingApprovalCard.tsx`
  - `frontend/src/app/genie/page.tsx`
  - `frontend/tests/genie-chat.test.tsx`
  - `frontend/e2e/m6_4_e2e.spec.ts`
  - `data/reports/m6_4_verification.md`
- Modified:
  - `frontend/src/types/api.ts`
  - `frontend/src/lib/api-client.ts`
  - `frontend/src/components/layout/Navbar.tsx`
  - `frontend/src/app/page.tsx`
  - `docs/FRONTEND_ARCHITECTURE.md`
  - `README.md`

## 3. Verification Results
- **Vitest + React Testing Library** (`cd frontend && npm test`):
  - **5 test files passed (5), 28 tests passed (28), 0 failed** in `2.25s`.
  - Includes 6 new M6.4 tests in `tests/genie-chat.test.tsx` (BFF auth/CSRF/POST-only proxy, multi-turn `conversation_id` + `sessionStorage` reload + New Conversation reset, account-switch isolation + logout cleanup, tool trace rendering + secret redaction + untrusted plain text, normal + two-stage `> ₹2,000` approval cards + duplicate click blocking, `503`/`401` error handling) alongside all 22 M6.1–M6.3 tests.
  - *Note:* Vitest tests use mocked `apiClient` / `fetch` responses for deterministic isolation.
- **ESLint** (`cd frontend && npm run lint`):
  - **0 errors**, 3 pre-existing React Compiler `watch()` warnings (`eval/page.tsx`, `profile/page.tsx`, `signup/page.tsx`).
- **Next.js Production Build** (`cd frontend && npm run build`):
  - **Passed** (`18/18` routes compiled, including `/genie`).
- **Playwright E2E** (`npx playwright test --workers=1 --reporter=list` against live Next.js + FastAPI + PostgreSQL + Groq + `/mcp`):
  - **4 passed (20.3s)**:
    - `m6_2_e2e.spec.ts` (live backend) — `4.6s`
    - `m6_3_e2e.spec.ts` (live backend) — `6.4s`
    - `m6_4_e2e.spec.ts` test 1 (**live Groq + live `/mcp` + PostgreSQL**: Eval auth -> `/genie` -> `search_restaurants` execution -> multi-turn continuation -> reload restore -> 0 orders created -> cross-user isolation -> logout) — `6.1s`
    - `m6_4_e2e.spec.ts` test 2 (**route-mocked `/api/proxy/agent/chat`** for deterministic two-stage `> ₹2,000` approval card UI verification without placing unintended real orders) — `848ms`
- **Backend Regression Suite** (`python -m pytest backend/tests -v`):
  - **91 passed, 0 failed, 0 skipped** in `95.37s` (`0:01:35`), including live Groq smoke test `test_live_groq_smoke_test[asyncio]`.

## 4. Known Limitations
- Because the backend does not expose a `GET /api/agent/conversations` history endpoint, past message transcripts are retained per-tab in `sessionStorage` keyed by `user_id` while the backend remains authoritative for conversation state and `pending_action`.
- Responses are delivered non-streaming because `POST /api/agent/chat` is a synchronous request/response endpoint.
