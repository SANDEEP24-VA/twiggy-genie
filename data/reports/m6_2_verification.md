# Twiggy Genie — M6.2 Restaurant Discovery, Menus & Cart Verification Report

- **Frontend Stack:** Next.js `16.5.3` (App Router, TypeScript), React `19.3.1`, Tailwind CSS `4.3.3`, Vitest `5.1.2`, Playwright (`@playwright/test`)
- **Backend Regression Baseline:** `91` M1–M5 backend tests

---

## 1. Test Results

1. **Vitest + React Testing Library (`cd frontend && npm test`):**
   - **3 test files passed, 17 tests passed, 0 failed in 2.01s**:
     - `tests/bff-security.test.ts` (8 passed — M6.1 BFF/cookie/CSRF/proxy)
     - `tests/auth-pages.test.tsx` (4 passed — M6.1 auth/eval/profile)
     - `tests/discovery-menu-cart.test.tsx` (5 passed — M6.2 dietary badges, discovery filters + client-side search, error state, menu + cross-contact disclaimer + add-to-cart + single-restaurant conflict, quantity update + removal + empty cart)
2. **ESLint (`cd frontend && npm run lint`):** **0 errors** (3 React Compiler `watch()` warnings from `react-hook-form`).
3. **Next.js Production Build (`cd frontend && npm run build`):** **PASS** — TypeScript check passed and all 14 routes compiled cleanly (including `/restaurants` and `/restaurants/[id]`).
4. **Playwright E2E (`e2e/m6_2_e2e.spec.ts` against live FastAPI + Next.js + PostgreSQL 15):**
   - **1 passed in 8.9s**: Eval session (`/eval`) → Profile (`/profile`) → Discovery (`/restaurants`, Bengaluru + `Chaat Hub 1`) → Menu (`/restaurants/R001`) → Add `D0001` (`₹343`) → Increment qty (`₹686`) → Remove (`Your cart is empty`) → Logout (`/login`).

---

## 2. Actual API Routes Used (via Next.js BFF `/api/proxy/*`)
- `GET /api/restaurants` (`city`, `cuisine`, `min_rating`, `price_band`, `available_only`, `max_travel_eta`)
- `GET /api/restaurants/{restaurant_id}/menu` (`diet`, `jain_friendly`, `max_price`, `max_spice`, `max_eta`, `exclude_allergen`)
- `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/{item_id}`, `DELETE /api/cart/items/{item_id}`

---

## 3. Files Created & Modified
- **Created:** `frontend/src/hooks/useCart.tsx`, `frontend/src/components/cart/CartDrawer.tsx`, `frontend/src/components/catalog/DietaryBadges.tsx`, `frontend/src/components/catalog/RestaurantCard.tsx`, `frontend/src/components/catalog/DishCard.tsx`, `frontend/src/app/restaurants/page.tsx`, `frontend/src/app/restaurants/[id]/page.tsx`, `frontend/tests/discovery-menu-cart.test.tsx`, `frontend/playwright.config.ts`, `frontend/e2e/m6_2_e2e.spec.ts`, `data/reports/m6_2_verification.md`.
- **Modified:** `frontend/src/types/api.ts`, `frontend/src/lib/api-client.ts`, `frontend/src/components/layout/Navbar.tsx`, `frontend/src/app/layout.tsx`, `frontend/src/app/page.tsx`, `frontend/package.json`, `frontend/package-lock.json`, `docs/FRONTEND_ARCHITECTURE.md`.

---

## 4. Known Limitations (M6.2 Scope)
- Checkout/order placement, high-value `> ₹2,000` approval UI, Genie AI chat, and live order tracking are intentionally deferred to M6.3–M6.4.
