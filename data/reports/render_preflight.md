# Render Deployment Preflight Audit (Free-Tier Ready)

- **Date:** 2026-12-27
- **Branch:** `master` (HEAD `97fdef3` + uncommitted M7/M8 work)
- **Blueprint Status:** **READY FOR FIRST DEPLOYMENT (after Git commit/push + manual `GROQ_API_KEY`)**

---

## 1. Final Free-Tier Corrections Verified
1. **Frontend Public HTTPS Backend URL (`render.yaml`, `frontend/src/lib/bff.ts`):**
   - `FASTAPI_BASE_URL` is wired via Blueprint `fromService` (`property: host`) on `twiggy-genie-api` (no private hostname dependency on Free tier).
   - `getFastApiBaseUrl()` normalizes bare Render hostnames to `https://<host>` while preserving `http://127.0.0.1:8000` for local development.
2. **Automatic Migrations & Idempotent Seeding (`scripts/render_start.py`, `render.yaml`):**
   - `startCommand: python scripts/render_start.py` runs `alembic upgrade head`, idempotent `scripts/seed_database.py`, and then `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`.
   - Verified repeated startup executions on `twiggy_genie_eval`: `restaurants=120`, `dishes=3000` with zero duplicates.
3. **Blueprint Schema & Runtime Compatibility:**
   - `render.yaml` validated against `yaml.safe_load` and Render Blueprint schema (`databases` + `services`, all in `singapore`, `plan: free`, no `preDeployCommand`, `NODE_VERSION: "20.19.0"`, `frontend/package-lock.json` present).
4. **MCP Production Host Security & PostgreSQL Normalization (`backend/app/database/config.py`):**
   - `postgres://` and `postgresql://` normalized to `postgresql+psycopg://` for Psycopg 3.
   - `PUBLIC_API_HOST` and `PUBLIC_FRONTEND_HOST` populate `mcp_allowed_hosts`, `https://` `mcp_allowed_origins`, and `mcp_resource_url` with DNS-rebinding protection enabled.

## 2. Remaining Pre-Deploy Items
1. **Commit & Push to GitHub:** M7/M8 changes are uncommitted on `master` (`97fdef3`).
2. **Groq API Key Quota:** Supply a Dev/paid-tier `GROQ_API_KEY` in Render Dashboard for public judging (current free-tier key has a 100 RPD limit).
