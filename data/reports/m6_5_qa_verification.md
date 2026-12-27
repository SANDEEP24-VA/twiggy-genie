# M6.5 Verification Report — Final Frontend QA, Accessibility & Walkthrough Readiness

**Status:** PASSED  
**Date:** 2026-12-27  

## 1. Routes Inspected & Audited
All 11 App Router pages and shared UI shells were audited:
- `/` (Landing)
- `/login`
- `/signup`
- `/eval`
- `/profile`
- `/restaurants`
- `/restaurants/[id]`
- `/checkout`
- `/orders`
- `/orders/[id]`
- `/genie`
- Shared components: `Navbar`, `Footer`, `CartDrawer`, `ToastProvider`, `PendingApprovalCard`, `ToolActivityPanel`, `Button`, `Badge`, `Card`.

## 2. Issues Found & Fixed During M6.5 QA
1. **WCAG 2.1 AA Color Contrast (`serious` axe-core findings):**
   - `bg-[#E75D4C]` with `text-white` (3.46:1) on active allergen pills (`eval`, `profile`, `signup`, `restaurants/[id]`) and `Button` `danger` variant → updated to `bg-[#B83223] text-white border-[#9E2A1C]` (> 5.9:1 contrast).
   - `text-[#2B3A55]/60` on white (`3.52:1`) in `/orders/[id]` inactive timeline steps → updated to `text-[#2B3A55]/85`.
   - `text-[#19253B]/60` (`4.19:1`) on `/genie` composer keyboard hint → updated to `text-[#19253B]/75`.
2. **Tablet (`768×1024`) Navbar Overflow:**
   - Desktop `Navbar` switched from mobile to full horizontal links at `md` (`768px`), which risked crowding/overflow on `768px` tablet viewports → updated breakpoint to `lg` (`1024px`) and added `break-all` on `ORDER {order.id}` in `/orders/[id]`.
3. **Keyboard, Focus & Dialog Ergonomics:**
   - Added `<a href="#main-content">Skip to main content</a>` in `frontend/src/app/layout.tsx`.
   - Added global `focus-visible` outline (`2px solid var(--tg-saffron)`) and `overflow-x: hidden` in `frontend/src/app/globals.css`.
   - Added `Escape`-to-close in `Navbar` mobile drawer and initial focus on `Close cart` button in `CartDrawer`.
4. **React Compiler ESLint Warnings (`react-hooks/incompatible-library`):**
   - Replaced `watch("allergens")` with `useWatch({ control, name: "allergens" })` in `eval/page.tsx`, `profile/page.tsx`, and `signup/page.tsx` → **0 ESLint errors, 0 warnings**.

## 3. Responsive Viewport Test Matrix (`m6_5_qa.spec.ts`)
| Viewport | Routes Tested | Horizontal Overflow | Result |
| :--- | :--- | :--- | :--- |
| Desktop `1440×900` | `/`, `/login`, `/signup`, `/eval`, `/profile`, `/restaurants`, `/restaurants/R001`, `/genie` | None (`scrollWidth <= innerWidth`) | **PASS** |
| Desktop `1280×800` | `/`, `/login`, `/signup`, `/eval`, `/checkout` (+ high-value dialog) | None (`scrollWidth <= innerWidth`) | **PASS** |
| Tablet `768×1024` | `/`, `/login`, `/signup`, `/eval`, `/orders`, `/orders/[id]` | None (`scrollWidth <= innerWidth`) | **PASS** |
| Mobile `390×844` | `/`, `/login`, `/signup`, `/eval`, `/restaurants/R001` + `CartDrawer` | None (`scrollWidth <= innerWidth`) | **PASS** |
| Mobile `360×800` | `/`, `/login`, `/signup`, `/eval`, `/genie` (+ expanded MCP Tool Activity) | None (`scrollWidth <= innerWidth`) | **PASS** |

## 4. Accessibility Audit Results (`@axe-core/playwright`)
- Ruleset: `wcag2a`, `wcag2aa`, `wcag21aa` across `/`, `/login`, `/signup`, `/eval`, `/profile`, `/restaurants`, `/restaurants/R001`, `/checkout`, `/orders`, `/orders/[id]`, `/genie`.
- **Critical violations:** `0`
- **Serious violations:** `0` (after fixing the 3 contrast findings above)

## 5. Verification Suite Totals
- **Vitest + React Testing Library** (`cd frontend && npm test`): **5 test files, 28 tests passed, 0 failed** (`11.03s`) — isolated component/BFF unit tests using mocked `apiClient`/`fetch`.
- **TypeScript Strict Check** (`cd frontend && npx tsc --noEmit`): **0 errors**.
- **ESLint** (`cd frontend && npm run lint`): **0 errors, 0 warnings**.
- **Next.js Production Build** (`cd frontend && npm run build`): **Passed** (`18/18` routes compiled).
- **Playwright E2E + QA Suite** (`npx playwright test --workers=1 --reporter=list`): **5 passed (1.6m)**:
  1. `m6_2_e2e.spec.ts` (live backend) — `4.4s`
  2. `m6_3_e2e.spec.ts` (live backend) — `6.5s`
  3. `m6_4_e2e.spec.ts` Test 1 (**live Groq + live `/mcp` + PostgreSQL**) — `57.3s`
  4. `m6_4_e2e.spec.ts` Test 2 (route-mocked `/api/proxy/agent/chat` for two-stage `> ₹2,000` UI state) — `1.6s`
  5. `m6_5_qa.spec.ts` (live backend + live Groq + `/mcp` + `@axe-core/playwright` + 5 viewports + 10 screenshots) — `22.7s`
- **Backend Regression Suite** (`python -m pytest backend/tests -v`): **91 passed, 0 failed, 0 skipped** (`98.20s`), including `test_live_groq_smoke_test[asyncio]`.

## 6. Visual Evidence Screenshots (`data/reports/qa_screenshots/m6_5/`)
1. `01_landing_desktop_1440.png` — Landing page hero, editorial typography, Royal Gold/Navy palette, and primary CTAs at `1440×900`.
2. `02_landing_mobile_390.png` — Responsive mobile landing page at `390×844` with hamburger menu and no overflow.
3. `03_restaurants_desktop_1440.png` — Authenticated restaurant discovery grid (`Chaat Hub 1`, filters, availability badges) at `1440×900`.
4. `04_menu_desktop_1440.png` — Restaurant menu (`R001`) with veg/Jain/spice/allergen badges and cross-contact notice at `1440×900`.
5. `05_cart_mobile_390.png` — Mobile `CartDrawer` at `390×844` with quantity controls and single-restaurant cart header.
6. `06_checkout_desktop_1280.png` — `/checkout` with backend order preview and high-value gate trigger at `1280×800`.
7. `07_high_value_approval_desktop_1280.png` — Distinct Stage 2 high-value (`> ₹2,000`) approval dialog with unchecked-by-default checkbox at `1280×800`.
8. `08_orders_tracking_tablet_768.png` — `/orders/[id]` order lifecycle timeline and cancellation controls at `768×1024`.
9. `09_genie_desktop_1440.png` — `/genie` conversational workspace with live Groq + MCP `search_restaurants` response at `1440×900`.
10. `10_genie_tool_activity_mobile_360.png` — `/genie` at `360×800` with expanded MCP Tool Activity panel (`Search Restaurants`, `OK`).

## 7. Known Limitations
- Live Groq + `/mcp` E2E tests depend on external Groq API latency and rate limits (occasional transient 502/timeout if Groq throttles back-to-back calls).
- `/genie` retains visible message transcripts in tab-scoped `sessionStorage` keyed by `user_id` because the backend does not expose a conversation-history listing endpoint; backend state remains authoritative.
