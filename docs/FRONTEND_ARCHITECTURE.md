# TWIGGY GENIE — Frontend Architecture (M6.1)

## 1. Stack & Pinned Versions
- **Framework:** Next.js `16.5.3` (App Router, TypeScript strict mode)
- **UI & Styling:** React `19.3.1`, Tailwind CSS `4.3.3`, `lucide-react@1.96.0`, `clsx`, `tailwind-merge`
- **Forms & Validation:** `react-hook-form@7.94.0`, `zod@4.6.7`, `@hookform/resolvers@7.0.34`
- **Testing:** `vitest@5.1.2`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@8.0.0`, `jsdom@31.3.0`

## 2. Design Foundation
- **Brand Tokens (`frontend/src/app/globals.css`):** Gold (`#D6A52A`), Saffron (`#FF941F`), Midnight Navy (`#19253B`), Warm Ivory (`#FFF8E9`), Emerald (`#247A53`), and Coral (`#E75D4C`), paired with `Fraunces`, `Plus Jakarta Sans`, and `JetBrains Mono`.
- **Reusable Primitives (`frontend/src/components/`):** `Button`, `Input`, `Card`, `Badge`, `Dialog`, `ToastProvider`, `Navbar`, and `Footer`.

## 3. Secure Next.js BFF & Authentication
- **Server-Only Backend URL:** `FASTAPI_BASE_URL` (never exposed to browser JS).
- **HttpOnly Cookie Session (`tg_session`):**
  - `POST /api/session/login` → FastAPI `POST /api/auth/login`
  - `POST /api/session/signup` → FastAPI `POST /api/auth/signup`
  - `POST /api/session/eval` → FastAPI `POST /api/eval/token` (accepts `{diet, allergens, city, budget}` without email/password; manual submit only)
  - `POST /api/session/logout` → FastAPI `POST /api/auth/logout` + clears cookie
  - Attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in `NODE_ENV=production`, no `Domain` attribute. Raw bearer tokens are **never** returned in JSON responses to browser JavaScript.
- **API Proxy (`/api/proxy/[...path]`):**
  - Reads `tg_session` cookie server-side and forwards `Authorization: Bearer <token>`.
  - Strict path/method allowlist (`isAllowedProxyPath`): blocks `..`, path traversal, `/mcp`, `/api/eval/token`, and unsupported routes (`403 Forbidden`).
  - Validates `Origin`/`Referer` vs `Host` on all state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) to prevent CSRF.

## 4. M6.1 Pages
- `/` — Editorial Landing Page with bespoke culinary imagery (`/images/hero-dosa.jpg`, `/images/hero-biryani.jpg`), discovery/eval CTAs, how-it-works, and Genie Shield safety messaging.
- `/login` & `/signup` — React Hook Form + Zod authentication pages.
- `/eval` — Evaluation access form (`diet`, `allergens`, `city`, `budget`).
- `/profile` — Authenticated profile management (`GET` / `PATCH /api/proxy/me`) with dietary/allergen safety notice and kitchen cross-contact disclaimer.

## 5. M6.2 Discovery, Menus & Interactive Cart
- **`/restaurants` (`RestaurantsPage`):** Authenticated discovery dashboard calling `GET /api/proxy/restaurants` with `city`, `cuisine`, `min_rating`, `price_band`, `available_only`, and `max_travel_eta`, plus client-side name/ID filtering over fetched results. Restaurant descriptions are rendered strictly as plain text (`untrusted_catalog_data`).
- **`/restaurants/[id]` (`RestaurantMenuPage`):** Loads `GET /api/proxy/restaurants/{id}/menu` with supported filters (`diet`, `jain_friendly`, `max_price`, `max_spice`, `max_eta`, `exclude_allergen`), displays `DishCard`s with `VegTypeBadge`, `JainBadge`, `SpiceMeter`, `AllergenList`, and `cross_contact_disclaimer`, and disables ordering when `!currently_available`.
- **Interactive Cart (`CartProvider` + `CartDrawer`):** Persists cart state via `GET /api/proxy/cart`, `POST /api/proxy/cart/items`, `PATCH /api/proxy/cart/items/{id}`, and `DELETE /api/proxy/cart/items/{id}` without independent client-side total calculation, surfacing backend single-restaurant (`409`) and dietary/allergen (`422`) errors clearly.

## 6. M6.3 Checkout, Two-Stage Approval & Order Tracking
- **`/checkout` (`CheckoutPage`):**
  - Calls `POST /api/proxy/orders/preview` (`delivery_address`, `delivery_lat`, `delivery_lng`, `max_budget`) and holds `confirmation_id` **exclusively in transient React state** (never in `localStorage`, `sessionStorage`, URLs, logs, or DOM text).
  - Automatically invalidates `activePreview` when `cart.version` changes, on `409` stale cart, or on `410` expired preview.
  - **Normal Approval (`<= ₹2,000`):** Distinct `Confirm & Place Order` click calls `POST /api/proxy/orders` (`high_value_confirmed: false`).
  - **High-Value Two-Stage Approval (`> ₹2,000`):** Stage 1 (`Proceed to High-Value Approval`) opens a dedicated dialog without placing; Stage 2 requires checking an unchecked-by-default checkbox before `Confirm & Place High-Value Order` sends `high_value_confirmed: true`.
  - Disables submit while placing and never silently retries `POST /api/proxy/orders` on ambiguous network/server failures.
- **`/orders` & `/orders/[id]`:**
  - Displays `GET /api/proxy/orders` and `GET /api/proxy/orders/{id}` with the exact backend lifecycle (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`, or `CANCELLED`), persisted `events` log, manual + optional 15s periodic refresh, and confirmation-gated cancellation (`POST /api/proxy/orders/{id}/cancel`) enabled only for `PLACED` and `ACCEPTED`.

## 7. M6.4 Genie AI Conversational Workspace
- **`/genie` (`GenieWorkspacePage` + `GenieChatSession`):**
  - Authenticated workspace backed strictly by `POST /api/proxy/agent/chat` (`FASTAPI_BASE_URL/api/agent/chat`). The browser never calls Groq or `/mcp` directly.
  - **User-Isolated Tab Persistence (`genie-storage.ts`):** Stores `{ userId, conversationId, messages, pendingAction }` in tab-scoped `sessionStorage` keyed by `tg_genie_chat_v1:<user_id>`. React keys `<GenieChatSession key={profile.user_id} />` to isolate transcripts on account switches, and `Navbar` clears `tg_genie_chat_v1:*` on logout. Raw `confirmation_id`, `token`, `access_token`, `authorization`, and `api_key` fields are redacted before rendering or storing.
  - **Untrusted Text & Tool Activity (`ToolActivityPanel.tsx`):** All messages and catalog/tool results render strictly as plain text (no `dangerouslySetInnerHTML`). Expandable activity panel maps the 8 MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with status badges (`OK`, `ERROR`, `BLOCKED`) and sanitized payloads.
  - **Deterministic Consent Cards (`PendingApprovalCard.tsx`):** Rendered exclusively from backend `pending_action`:
    - `stage === "awaiting_confirm"` sends `"confirm order"` through `/api/proxy/agent/chat` (never calling `POST /api/orders` directly).
    - `stage === "awaiting_high_value_confirm"` renders a distinct second approval card for `> ₹2,000` orders and sends `"confirm high-value order"` through `/api/proxy/agent/chat`.
    - Duplicate clicks are blocked while `sending` is active.

## 8. M6.5 Accessibility, Responsive QA & Polish
- **WCAG 2.1 AA Compliance:** Automated `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`) audits verify zero critical/serious violations across all 11 routes (`/`, `/login`, `/signup`, `/eval`, `/profile`, `/restaurants`, `/restaurants/[id]`, `/checkout`, `/orders`, `/orders/[id]`, `/genie`).
- **Keyboard & Dialog Accessibility:** Added skip-to-main-content link in `layout.tsx`, global `focus-visible` saffron ring in `globals.css`, `Escape`-to-close on `Navbar` mobile drawer and `CartDrawer`, and initial close-button focus when `CartDrawer` opens.
- **Responsive Breakpoints:** Verified zero horizontal overflow across `1440×900`, `1280×800`, `768×1024`, `390×844`, and `360×800`; desktop `Navbar` switches to the mobile drawer below `lg` (`1024px`) so tablet (`768px`) never overflows.
- **Code Quality:** Replaced `react-hook-form` `watch()` with `useWatch()` in `eval`, `profile`, and `signup` pages, eliminating all ESLint React Compiler warnings (`0 errors, 0 warnings`).
