# Twiggy Genie — M6.3 Checkout, Order Placement & Tracking Verification Report

- **Frontend Stack:** Next.js `16.5.3` (App Router, TypeScript), React `19.3.1`, Tailwind CSS `4.3.3`, Vitest `5.1.2`, Playwright (`@playwright/test`)
- **Backend Regression Baseline:** `91` M1–M5 backend tests

---

## 1. Test Results

1. **Vitest + React Testing Library (`cd frontend && npm test`):**
   - **4 test files passed, 22 tests passed, 0 failed in 2.04s**:
     - `tests/bff-security.test.ts` (8 passed — M6.1)
     - `tests/auth-pages.test.tsx` (4 passed — M6.1)
     - `tests/discovery-menu-cart.test.tsx` (5 passed — M6.2)
     - `tests/checkout-orders.test.tsx` (5 passed — M6.3: preview without placing + hidden `confirmation_id`, normal explicit confirmation, two-stage `> ₹2,000` high-value approval, `410`/`409` stale/expired preview clearing, `/orders` + `/orders/[id]` timeline & eligible cancellation, `PREPARING` non-cancellable check)
2. **ESLint (`cd frontend && npm run lint`):** **0 errors** (3 React Compiler `watch()` warnings from `react-hook-form`).
3. **Next.js Production Build (`cd frontend && npm run build`):** **PASS** — TypeScript check passed and all 17 routes compiled cleanly (`/checkout`, `/orders`, `/orders/[id]` included).
4. **Playwright E2E (`npx playwright test` against live Next.js + FastAPI + PostgreSQL 15):**
   - **2 passed in 15.0s**:
     - `e2e/m6_2_e2e.spec.ts` (passed in 7.0s)
     - `e2e/m6_3_e2e.spec.ts` (passed in 13.6s — Eval session → add `D0001` → `/checkout` preview → place order → `/orders/[id]` `PLACED` → cancel via dialog → `CANCELLED` → `/orders` history → cross-user isolation `Order Unavailable`)

---

## 2. Actual Backend Endpoints & Contracts Integrated
- `POST /api/orders/preview` (`delivery_address`, `delivery_lat`, `delivery_lng`, `max_budget` → `confirmation_id`, `cart_version`, `final_amount`, `eta_minutes`, `requires_high_value_confirm`, `expires_at`)
- `POST /api/orders` (`confirmation_id`, `recipient_name`, `delivery_address`, `max_budget`, `high_value_confirmed` → `OrderRead`)
- `GET /api/orders`, `GET /api/orders/{order_id}`, `POST /api/orders/{order_id}/cancel`

---

## 3. Files Created & Modified
- **Created:** `frontend/src/app/checkout/page.tsx`, `frontend/src/app/orders/page.tsx`, `frontend/src/app/orders/[id]/page.tsx`, `frontend/tests/checkout-orders.test.tsx`, `frontend/e2e/m6_3_e2e.spec.ts`, `data/reports/m6_3_verification.md`.
- **Modified:** `frontend/src/types/api.ts`, `frontend/src/lib/api-client.ts`, `frontend/src/components/cart/CartDrawer.tsx`, `frontend/src/components/layout/Navbar.tsx`, `docs/FRONTEND_ARCHITECTURE.md`.

---

## 4. Known Limitations (M6.3 Scope)
- Genie AI chat workspace (`/genie`) and Judge/MCP/Security analytics views belong to M6.4+.
- Order tracking uses manual refresh and optional 15s periodic polling (not WebSocket/SSE push).
