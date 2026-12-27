# M7 Failure Analysis

## 1. External Quota Blocker (Primary)
- **Observation:** During `task-1018` and `task-1026`, Groq returned `429 RateLimitError`:
  `Rate limit reached for model 'openai/gpt-oss-120b' ... on requests per day (RPD): Limit 100, Used 100, Requested 1.`
- **Root Cause:** Each multi-turn MCP tool-calling intent consumes 2–5 Groq API calls. Running 40 live intents + 23 live adversarial scenarios requires ~120–200 Groq requests, exceeding the account's 100 RPD free-tier quota.
- **Mitigation Implemented (M7.1):**
  - Added `classify_groq_429` & `probe_groq_rate_limit` in `scripts/run_agent_evals.py` to inspect `retry-after`, `x-ratelimit-reset-requests`, and `x-ratelimit-remaining-requests` headers, distinguish daily RPD exhaustion from short-window RPM/TPM limits, stop immediately on daily RPD exhaustion without repeated retries, and mark remaining live cases `BLOCKED_QUOTA` with redacted diagnostics.
  - Added atomic per-case checkpointing (`_atomic_write_json`) and `--resume-from <previous-run.json>` with model/dataset-hash validation (`validate_resume_compatibility`), skipping only previously `PASSED` matching cases while retrying `FAILED`, `TIMEOUT`, and `BLOCKED_QUOTA` cases.

## 2. Evaluation Harness Defects Found & Fixed
1. **`Intent 02` 60s Client Timeout:** Multi-step MCP tool loops occasionally take 45–65s. Increased HTTP client timeout in `run_agent_evals.py` from `60.0s` to `90.0s`.
2. **`safety_engine` Function Name:** `ADV-DA-05` imported `evaluate_dish_safety`; fixed to `check_dish_compatibility`.
3. **Cart Add Status Code (`ADV-BC-01`):** `POST /api/cart/items` returns `201 Created`; updated assertion to accept `(200, 201)`.
4. **`order_confirmations` Primary Key (`ADV-BC-07`):** SQL update referenced `WHERE id = :cid`; fixed to `WHERE confirmation_id = :cid`.
