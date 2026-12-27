# TWIGGY GENIE — Render Deployment Guide (Free Tier)

This guide describes how to deploy **Twiggy Genie** on Render using `render.yaml` (Python Web Service + Node Web Service + Render-managed PostgreSQL 15 in `singapore`).

---

## 1. Architecture Overview
1. **`twiggy-genie-db` (Render PostgreSQL 15):** Managed PostgreSQL database (`singapore`). `Settings._normalize_database_url` automatically normalizes Render's `postgres://` / `postgresql://` connection string to `postgresql+psycopg://` for Psycopg 3.
2. **`twiggy-genie-api` (Render Python Web Service):** Starts via `python scripts/render_start.py`, which safely runs `alembic upgrade head`, idempotent `scripts/seed_database.py`, and then `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`.
   - `AgentService` connects in-process over `http://127.0.0.1:10000/mcp`.
   - `PUBLIC_API_HOST` and `PUBLIC_FRONTEND_HOST` are injected via Render Blueprint `fromService` references, and `Settings._apply_public_hosts_to_mcp` builds `mcp_allowed_hosts`, `mcp_allowed_origins` (`https://...`), and `mcp_resource_url` while keeping DNS-rebinding protection enabled and preserving `127.0.0.1:*` / `localhost:*`.
3. **`twiggy-genie-web` (Render Node Web Service, Node `20.19.0`):** Runs Next.js 16 App Router (`frontend/`).
   - Retains the server-side BFF (`/api/session/*`, `/api/proxy/*`) and `HttpOnly`, `SameSite=Lax`, `Secure` cookies (`NODE_ENV=production`).
   - `FASTAPI_BASE_URL` receives `twiggy-genie-api`'s public hostname via `fromService` (`property: host`) and `getFastApiBaseUrl()` in `frontend/src/lib/bff.ts` normalizes it to `https://<host>`.

---

## 2. Free-Tier Automatic Migrations & Idempotent Seeding
- Render Free web services do **not** support `preDeployCommand`.
- Instead, `twiggy-genie-api` uses `startCommand: python scripts/render_start.py`, which:
  1. Runs `python -m alembic -c backend/alembic.ini upgrade head`.
  2. Runs `python scripts/seed_database.py` (validates datasets and idempotently seeds **120 restaurants** and **3,000 dishes** without duplicating records across restarts).
  3. Starts `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`.

---

## 3. Exact Dashboard Settings & Commands

### Backend (`twiggy-genie-api`)
- **Runtime:** Python 3 (`plan: free`, `region: singapore`)
- **Build Command:** `pip install -r backend/requirements.txt`
- **Start Command:** `python scripts/render_start.py`
- **Health Check Path:** `/health`

### Frontend (`twiggy-genie-web`)
- **Runtime:** Node (`NODE_VERSION: 20.19.0`, `plan: free`, `region: singapore`, `rootDir: frontend`)
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm run start -- -H 0.0.0.0 -p $PORT`
- **Health Check Path:** `/`

---

## 4. Environment Variables Summary
- **`twiggy-genie-api`:** `APP_ENV=production`, `PORT=10000`, `DATA_DIR=.`, `DATABASE_URL` (from `twiggy-genie-db`), `AGENT_LLM_PROVIDER=groq`, `GROQ_MODEL=openai/gpt-oss-120b`, `GROQ_TIMEOUT_SECONDS=30.0`, `GROQ_API_KEY` (manual secret), `MCP_SERVER_URL=http://127.0.0.1:10000/mcp`, `PUBLIC_API_HOST` (from service), `PUBLIC_FRONTEND_HOST` (from service).
- **`twiggy-genie-web`:** `NODE_ENV=production`, `NODE_VERSION=20.19.0`, `PORT=10000`, `FASTAPI_BASE_URL` (from `twiggy-genie-api` `host`, normalized to `https://<host>`).

---

## 5. Post-Deploy Smoke Tests
1. `curl -s https://<API_HOST>/health` → `{"status":"ok","database":"connected","restaurants_count":120,"dishes_count":3000}`
2. `curl -s -X POST https://<API_HOST>/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'` → `{"token":"..."}`
3. `curl -i https://<API_HOST>/mcp` → `HTTP/1.1 401 Unauthorized`
4. Open `https://<FRONTEND_HOST>/eval` and verify BFF login, `/restaurants`, `/genie`, and `/orders`.
