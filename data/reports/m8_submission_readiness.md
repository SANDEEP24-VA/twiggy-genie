# M8 Submission Readiness Report — TWIGGY GENIE

- **Date:** 2026-12-27
- **Scope:** Static submission readiness summary prepared in parallel while M7 evaluation runs.

---

## 1. Implemented Platform Capabilities (M1–M7.2)
- **M1 — Dataset & PostgreSQL Foundation:**
  - Alembic migrations (`0001`–`0005`) and idempotent seeding of **120 restaurants** and **3,000 dishes** across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`), preserving all original IDs, `spice_level=0`, 62 non-egg dishes with `egg` allergens, 9 closed restaurants, and 8 prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
- **M2 — Authentication & Commerce API:**
  - Argon2id password hashing, SHA-256 hashed opaque bearer tokens, `POST /api/auth/signup|login|logout`, `GET|PATCH /api/me`, and exact `POST /api/eval/token` contract (`{"token": "..."}`).
  - Restaurant discovery, Asia/Kolkata open-hours & overnight window checks, Haversine ETA, single-restaurant cart with versioning, and atomic `preview_order` → `place_order` lifecycle (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`).
- **M3 — Genie Shield Security Hardening:**
  - Deterministic diet (`veg`, `jain`, `eggetarian`, `nonveg`), independent allergen exclusions, fail-safe unknown allergen handling, budget enforcement + `> ₹2,000` two-stage approval, untrusted-data prompt-injection boundaries, single-use cart-bound confirmations (`409`/`410`), and strict per-user isolation.
- **M4 — Streamable HTTP MCP Server (`/mcp`):**
  - Official `mcp==2.4.1` Streamable HTTP transport with bearer-token verification and all 8 exact tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- **M5 & M7.2 — AI Agent Orchestration (`POST /api/agent/chat`):**
  - Dual-provider support via `AGENT_LLM_PROVIDER`: Groq (`openai/gpt-oss-120b`) and local Ollama (`qwen3:4b-instruct-2507-q4_K_M`, `4096` context).
  - Deterministic `ConsentController` blocks direct model `place_order`, vague approvals, and unrequested `cancel_order`.
- **M6.1–M6.5 — Next.js App Router Frontend & QA:**
  - Secure `HttpOnly`-cookie BFF proxy (`/api/session/*`, `/api/proxy/*`) with CSRF Origin/Host validation.
  - Responsive pages across 11 routes (`/`, `/login`, `/signup`, `/eval`, `/profile`, `/restaurants`, `/restaurants/[id]`, `/checkout`, `/orders`, `/orders/[id]`, `/genie`), WCAG 2.1 AA contrast & keyboard navigation, and 10 captured QA screenshots.

---

## 2. Previously Verified Test Suites (Pre-M8 Snapshot)
- **Frontend Unit & BFF Tests (Vitest + RTL):** **28 passed, 0 failed** (5 files, mocked `apiClient`/`fetch`).
- **TypeScript & ESLint:** **0 errors, 0 warnings**; Next.js production build **18/18 routes**.
- **Playwright E2E & M6.5 Accessibility/Responsive QA:** **5 passed** (live backend + live Groq/MCP search + 5 viewports + `@axe-core/playwright` 0 critical/serious violations across all 11 routes).
- **M7 & M7.1 Harness Unit Tests:** **7 passed**.
- **M7 Deterministic Adversarial Suite (`twiggy_genie_eval`):** **13 / 13 passed** (`0` safety violations).
- **M7.2 Ollama Unit & Live Smoke Tests:** **5 passed** (including live `qwen3:4b-instruct-2507-q4_K_M` + `/mcp` + PostgreSQL smoke test at `2572.4 ms`).
- **M1–M5 Backend Suite (pre-Ollama run):** **91 passed**; post-M7.2 run recorded **102 passed, 1 failed** (`test_live_groq_smoke_test` failed with HTTP `502` due to Groq's 100 RPD free-tier quota exhaustion).

---

## 3. Incomplete M7 Evaluation Work (Pending Active Run Completion)
- **40-Intent Live Benchmark & 23 Live Adversarial Scenarios:** Previously blocked under Groq's 100 RPD limit on `openai/gpt-oss-120b` (5/6 initial intents passed, 1 timed out at 60s before timeout was raised to 90s; Intents 7–40 and 23 live adversarial scenarios returned `BLOCKED_QUOTA`).
- An M7 evaluation run is currently in progress externally in PowerShell; **do not claim incomplete M7 cases as passed** until the final M7 run artifact is inspected and verified.

---

## 4. Known Deployment & Operational Limitations
- **Local-First Deployment:** Currently configured for local PostgreSQL, local FastAPI/MCP (`127.0.0.1:8000`), local Next.js (`127.0.0.1:3000`), and optional local Ollama (`127.0.0.1:11434`). Production cloud deployment (TLS termination, reverse proxy, managed secrets, production `mcp_allowed_hosts`/`mcp_allowed_origins`) is not yet executed.
- **Groq Free-Tier Quota:** Multi-step MCP tool calling consumes 2–5 Groq requests per turn, exceeding the 100 RPD free-tier limit for full 63-case live Groq sweeps.
- **Chat Transcript Persistence:** Backend persists durable conversations in PostgreSQL, while `/genie` retains visible message history in tab-scoped `sessionStorage` keyed by `user_id` because no conversation-history listing endpoint is exposed.
- **Cross-Contact Disclaimer:** Allergen metadata reflects dataset tags; kitchen cross-contact freedom is never guaranteed.
