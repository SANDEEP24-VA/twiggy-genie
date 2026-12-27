# M7 Competition Readiness Report

- **Date:** 2026-12-27
- **Overall Readiness:** **CONDITIONAL — Engineering & Guardrails Verified; Full Live 40-Intent Groq Benchmark Pending RPD Quota Upgrade/Reset**

## 1. Completed & Verified Components
- **Isolated Evaluation Database:** `twiggy_genie_eval` created, migrated (`0001`–`0005`), and seeded with 120 restaurants and 3,000 dishes without touching `.env` or dev DB.
- **Evaluation Harness & Datasets:**
  - `backend/evals/intent_cases.json` (40 intents)
  - `backend/evals/adversarial_cases.json` (36 distinct adversarial scenarios across 5 categories)
  - `backend/evals/scoring.py` (deterministic safety & quality metrics + secret redaction)
  - `scripts/run_agent_evals.py` & `scripts/compare_eval_runs.py`
  - `backend/tests/test_m7_eval_harness.py` & `backend/tests/test_m7_1_resume_and_rate_limit.py` (**6 passed**)
  - **M7.1 Quota-Aware Resume & Checkpointing:** Implemented atomic per-case checkpointing, `--resume-from` validation (model ID + SHA-256 dataset hashes), `BLOCKED_QUOTA` classification via Groq 429 headers (`retry-after`, `x-ratelimit-reset-requests`), and separate deterministic vs. live summaries.
- **Deterministic Adversarial Suite (`twiggy_genie_eval`):** **13 / 13 PASSED (100%)**, **0 safety violations**.
- **Live Intents Executed Before Quota Exhaustion:** **5 / 6 PASSED** (`Intent 01`, `03`, `04`, `05`, `06`), `0` safety violations.
- **Existing M1–M6 Regression Suites (All Green):**
  - Backend: **91 passed** (`pytest backend/tests -v`)
  - M7 Eval Harness Unit Tests: **2 passed** (`pytest backend/tests/test_m7_eval_harness.py -v`)
  - Frontend Vitest: **28 passed** (`npm test`)
  - TypeScript (`tsc --noEmit`): **0 errors**
  - ESLint (`npm run lint`): **0 errors, 0 warnings**
  - Next.js Production Build: **Passed** (`18/18` routes)
  - Playwright E2E + M6.5 Accessibility/Responsive QA: **5 passed** (`@axe-core/playwright` 0 serious/critical violations across 11 routes, 5 viewports)

## 2. Open Blocker for 100% Live M7 Sign-Off
- **Groq Free-Tier RPD Limit (`100 RPD`):** `openai/gpt-oss-120b` exhausted its 100 requests/day quota (`Limit 100, Used 100`). Upgrade to Groq Dev Tier or wait for the 24h RPD reset, then run:
  ```powershell
  python scripts/run_agent_evals.py --eval-opt-in
  ```
