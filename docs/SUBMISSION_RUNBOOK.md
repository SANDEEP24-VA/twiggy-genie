# TWIGGY GENIE — Submission & Local Startup Runbook

This runbook documents the verified local startup sequence for **Twiggy Genie** (INDIA AI Open Round 2) using the project's actual configuration.

---

## 1. Prerequisites
- **PostgreSQL 15** running locally (with `.env` configured from `.env.example`; never commit `.env`).
- **Python 3.14+** with backend dependencies installed (`pip install -r backend/requirements.txt`).
- **Node.js 20+** with frontend dependencies installed (`cd frontend && npm install`).
- **AI Provider (choose one):**
  - **Local Ollama** (`0.40.25+`, `http://localhost:11434`) with `qwen3:4b-instruct-2507-q4_K_M` pulled (`num_ctx=4096`).
  - **Groq API** (`openai/gpt-oss-120b`) with `GROQ_API_KEY` set in `.env`.

---

## 2. Database Migration & Dataset Seeding
From the repository root:
```powershell
python -m alembic -c backend/alembic.ini upgrade head
python scripts/seed_database.py
```
This imports the verified official dataset (**120 restaurants**, **3,000 dishes**) idempotently while preserving all original IDs (`R001`–`R120`, `D0001`–`D3000`), `spice_level=0`, allergen tags, closed-restaurant flags, and the 8 prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).

---

## 3. Start Local Ollama (Optional Local Provider)
```powershell
ollama serve
# Verify model is available:
ollama list
```
Expected model: `qwen3:4b-instruct-2507-q4_K_M` (`4096` context window).

---

## 4. Start FastAPI Backend + Remote `/mcp` Server
### Option A — Local Ollama Provider (recommended when Groq RPD quota is limited)
```powershell
$env:AGENT_LLM_PROVIDER = "ollama"
$env:OLLAMA_BASE_URL = "http://localhost:11434"
$env:OLLAMA_MODEL = "qwen3:4b-instruct-2507-q4_K_M"
$env:OLLAMA_TIMEOUT_SECONDS = "180"
$env:PYTHONPATH = "."
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### Option B — Default Groq Provider
```powershell
$env:PYTHONPATH = "."
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Verify backend & MCP readiness:
- OpenAPI spec: `http://127.0.0.1:8000/openapi.json`
- Streamable HTTP MCP endpoint: `http://127.0.0.1:8000/mcp` (requires `Authorization: Bearer <TOKEN>`)
- Evaluation token endpoint: `POST http://127.0.0.1:8000/api/eval/token`

---

## 5. Start Next.js Frontend (`frontend/`)
Ensure `frontend/.env.local` contains:
```env
FASTAPI_BASE_URL=http://127.0.0.1:8000
```
Build and start (or run dev mode):
```powershell
cd frontend
npm run build
npm run start -- -H 127.0.0.1 -p 3000
```
Open `http://127.0.0.1:3000` in your browser.

---

## 6. Key Application Routes
- `/` — Editorial landing page
- `/eval` — Evaluation access (`diet`, `allergens`, `city`, `budget` → `POST /api/eval/token` stored in `HttpOnly` cookie)
- `/login`, `/signup`, `/profile` — User authentication & dietary/allergen profile
- `/restaurants`, `/restaurants/[id]` — Restaurant discovery, menu filters, dietary/allergen badges, & interactive `CartDrawer`
- `/checkout` — Order preview (`POST /api/orders/preview`), normal confirmation, & two-stage `> ₹2,000` approval
- `/orders`, `/orders/[id]` — Order history, 5-stage lifecycle tracking, & confirmation-gated cancellation
- `/genie` — Twiggy Genie AI conversational workspace (`POST /api/agent/chat`) with expandable MCP tool activity & deterministic consent cards
