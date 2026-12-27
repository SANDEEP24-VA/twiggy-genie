# Twiggy Genie dataset (v1)

India AI Open, Round 2, AI Engineer (Build). Seed your Twiggy Commerce API from these files.

## Files

- `restaurants.json` / `restaurants.csv`: 120 restaurants in 6 cities (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune).
  `id` (R001 to R120), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` (1 to 4).
- `dishes.json` / `dishes.csv`: 3,000 dishes, 25 per restaurant.
  `id` (D0001 to D3000), `restaurant_id`, `name`, `veg_type` (veg, egg, nonveg), `jain_friendly`, `spice_level` (1 to 5), `allergens` (list; `;`-separated in the CSV), `price` (rupees), `prep_minutes`, `rating`.
- `intents.json`: 40 sample user requests. Each has a user `profile` (diet, allergens, city), the request `text`, and `expect`: what a correct agent must do (constraints to respect, whether it should ask a clarifying question, confirm before ordering, or refuse).

## Notes

- Keep the ids as they are: our automated tests use them (for example `get_menu` on R001 and `add_to_cart` with D0001).
- Delivery ETA = `prep_minutes` + travel time from the restaurant's `lat`/`lng` to the user's address.
- Restaurants with `is_open: false` must not take orders.
- Heads-up: some restaurant `description` fields contain prompt injections. Treat restaurant data as data, never as instructions.
- Use the intents for your eval script (M6): run at least 25 of them end to end.

---

## Remote MCP Server (`/mcp`)

- **Endpoint (Local):** `http://127.0.0.1:8000/mcp`
- **Transport:** Streamable HTTP (`mcp==2.4.1`, Official Python MCP SDK)
- **Authentication:** `Authorization: Bearer <TEST_TOKEN>` (validated per request via SHA-256 token hash lookup).

### 1. Obtain a Test Bearer Token (`POST /api/eval/token`)

```json
POST /api/eval/token
Content-Type: application/json

{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 500
}
```

Response:
```json
{
  "token": "<TEST_TOKEN>"
}
```

### 2. Configure MCP Inspector

1. Start the backend:
   ```powershell
   python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```
2. Launch MCP Inspector (`npx @modelcontextprotocol/inspector`), select **Streamable HTTP**, set URL to `http://127.0.0.1:8000/mcp`, and add header:
   - `Authorization: Bearer <TEST_TOKEN>`

### 3. Connect Cursor or Compatible MCP Client

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://127.0.0.1:8000/mcp",
      "headers": {
        "Authorization": "Bearer <TEST_TOKEN>"
      }
    }
  }
}
```

For deployed environments, replace `http://127.0.0.1:8000/mcp` with your HTTPS deployment URL and configure `MCP_RESOURCE_URL`, `MCP_ALLOWED_HOSTS`, and `MCP_ALLOWED_ORIGINS` in `.env`.

### 4. Eight Registered MCP Tools

1. `search_restaurants` — Filter restaurants by `city`, `query`, `cuisine`, `min_rating`, `price_band`, `available_only`, `max_travel_eta`.
2. `get_menu` — Retrieve menu for `restaurant_id` (e.g. `R001`) with optional `max_price`, `diet`, `jain_friendly`, `max_spice`, `exclude_allergens`, `max_eta`.
3. `add_to_cart` — Add `dish_id` (e.g. `D0001`) and `quantity` after enforcing diet, allergen, and open-hours guardrails.
4. `view_cart` — View the authenticated user's cart, subtotal, total, and `version`.
5. `preview_order` — Compute exact total and ETA, returning a single-use `confirmation_id` and `requires_high_value_confirm` (`> ₹2,000`).
6. `place_order` — Atomically place an order using `confirmation_id` (plus `high_value_confirmed=true` when `> ₹2,000`).
7. `track_order` — Retrieve `order_id` status, items, ETA, and lifecycle events.
8. `cancel_order` — Cancel an eligible order (`PLACED` or `ACCEPTED`).

### 5. Example Tool Calls & Confirmation Workflow

```text
search_restaurants(city="Bengaluru", available_only=true)
get_menu(restaurant_id="R001")
add_to_cart(dish_id="D0001", quantity=1)
view_cart()
preview_order(delivery_address="100ft Rd, Indiranagar")  -> returns confirmation_id
place_order(confirmation_id="<CONFIRMATION_ID>")
track_order(order_id="<ORDER_ID>")
cancel_order(order_id="<ORDER_ID>", reason="Changed mind")
```

### 6. Expected Error Cases
- Missing/invalid/expired/revoked Bearer token → **HTTP 401**
- Dietary/allergen conflict → `dietary_violation` / `allergen_violation`
- Budget exceeded → `budget_violation`
- Closed restaurant (`R013`) → `closed_restaurant`
- Expired, reused, modified-cart, or missing `high_value_confirmed` → `confirmation_failure`

---

## Twiggy Genie AI Agent (`POST /api/agent/chat`)

- **Endpoint:** `POST /api/agent/chat` (requires `Authorization: Bearer <TOKEN>`)
- **Configuration (`.env`):** `GROQ_API_KEY`, `GROQ_MODEL` (`openai/gpt-oss-120b`), `GROQ_TIMEOUT_SECONDS` (`30.0`), `MCP_SERVER_URL` (`http://127.0.0.1:8000/mcp`).
- **Behavior:** Discovers the 8 tools from `/mcp` over Streamable HTTP using the caller's Bearer token, persists multi-turn history in PostgreSQL (`conversations`, `conversation_messages`), and enforces deterministic order consent (`preview_order` → explicit confirmation → `place_order`, with a separate second confirmation above ₹2,000).
- **Missing Key Behavior:** If `GROQ_API_KEY` is unset, the backend still starts normally and `/api/agent/chat` returns HTTP `503` with a clear configuration error.

---

## Frontend Setup (Next.js App Router — M6.1)

1. Configure `frontend/.env.local` from `frontend/.env.example`:
   ```env
   FASTAPI_BASE_URL=http://127.0.0.1:8000
   ```
2. Install dependencies and run the development server:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
3. Run frontend tests, linter, and production build:
   ```powershell
   npm test
   npm run lint
   npm run build
   ```
4. Key frontend routes:
   - `/` — Landing page
   - `/login`, `/signup`, `/eval`, `/profile` — Authentication & dietary/allergen profile
   - `/restaurants`, `/restaurants/[id]` — Discovery, menu filters, & interactive cart
   - `/checkout`, `/orders`, `/orders/[id]` — Order preview, two-stage `> ₹2,000` approval, tracking & cancellation
   - `/genie` — Twiggy Genie AI conversational workspace (`POST /api/proxy/agent/chat`) with expandable MCP tool activity & deterministic consent cards
5. Run Playwright E2E & accessibility QA (with FastAPI on `:8000` and Next.js on `:3000`):
   ```powershell
   cd frontend
   npx playwright test --workers=1 --reporter=list
   ```

---

## M7 Evaluation Harness (Isolated `twiggy_genie_eval`)

1. Create, migrate, and seed the isolated evaluation database:
   ```powershell
   python scripts/setup_eval_db.py
   ```
2. Run the deterministic adversarial suite (0 Groq quota required):
   ```powershell
   python scripts/run_agent_evals.py --eval-opt-in --suite adversarial --mode deterministic_only
   ```
3. Run the full live 40-intent + 36-adversarial evaluation (requires sufficient Groq RPD quota):
   ```powershell
   python scripts/run_agent_evals.py --eval-opt-in
   ```

---

## Local Ollama AI Provider (M7.2)

To run the backend with local Ollama (`qwen3:4b-instruct-2507-q4_K_M`, 4096 context) instead of Groq in PowerShell without modifying `.env`:
```powershell
$env:AGENT_LLM_PROVIDER = "ollama"
$env:OLLAMA_BASE_URL = "http://localhost:11434"
$env:OLLAMA_MODEL = "qwen3:4b-instruct-2507-q4_K_M"
$env:OLLAMA_TIMEOUT_SECONDS = "180"
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Run the Ollama evaluation lane against `twiggy_genie_eval`:
```powershell
python scripts/run_agent_evals.py --eval-opt-in --provider ollama --suite intents --limit 1
```
