# Twiggy Genie — M6.1 Frontend Foundation & Secure Auth Verification Report

- **Frontend Stack:** Next.js `16.5.3` (App Router, TypeScript), React `19.3.1`, Tailwind CSS `4.3.3`, `lucide-react@1.96.0`, `react-hook-form@7.94.0`, `zod@4.6.7`, `@hookform/resolvers@7.0.34`, `vitest@5.1.2`, `@testing-library/react@16.3.3`
- **Backend Regression Baseline:** `91 passed in 102.74s` (all M1–M5 backend tests green, zero backend files modified)

---

## 1. Frontend Build, Lint & Unit Tests

1. **Vitest Suite (`cd frontend && npm test`):**
   - **2 test files passed, 12 tests passed, 0 failed in 2.03s**:
     - `tests/bff-security.test.ts` (8 passed): login/signup/eval `HttpOnly` cookie attributes (`SameSite=Lax`, `Path=/`, `Secure` in production), raw token never returned to JS, logout cookie clearing, CSRF Origin rejection (`403`), proxy `401` on missing cookie, proxy `403` on `/mcp` & traversal paths, authenticated `GET`/`PATCH /api/proxy/me`.
     - `tests/auth-pages.test.tsx` (4 passed): Login submission, Signup mobile/desktop form rendering, Eval Access (no email/password, no auto-request on mount), Profile read & `PATCH` update with cross-contact disclaimer.
2. **ESLint (`cd frontend && npm run lint`):** **0 errors** (3 React Compiler `watch()` warnings from `react-hook-form`).
3. **Production Build (`cd frontend && npm run build`):** **PASS** — TypeScript strict check passed and all 12 static/dynamic routes compiled cleanly.

---

## 2. Live Next.js + FastAPI Integration Verification

Executed against live `uvicorn backend.app.main:app` (`127.0.0.1:8000`) and live `next dev` (`127.0.0.1:3000`):
- **Pages Rendered (`200 OK`):** `/`, `/login`, `/signup`, `/eval`, `/profile`.
- **Eval Session (`POST /api/session/eval` → `POST /api/eval/token`):** Set `HttpOnly; SameSite=Lax; Path=/` cookie; returned `{"authenticated": true, "is_eval": true}` with no token in JSON.
- **Profile Round-Trip (`GET` & `PATCH /api/proxy/me`):** Loaded and updated `diet` and `default_budget` cleanly.
- **Security Checks:** `POST /api/proxy/mcp` returned `403 Forbidden`; cross-origin `Origin: https://evil.example.com` `PATCH /api/proxy/me` returned `403 Forbidden`; `POST /api/session/logout` cleared the cookie and subsequent `GET /api/proxy/me` returned `401`.
- **Signup & Login (`POST /api/session/signup` & `POST /api/session/login`):** Registered and logged in a live PostgreSQL user without exposing any bearer token to browser JS.

---

## 3. Startup Commands
```powershell
# Terminal 1 — FastAPI Backend
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Next.js Frontend
cd frontend
npm run dev
```
