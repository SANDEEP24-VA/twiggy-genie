# TWIGGY GENIE — 3-Minute Competition Demonstration Script

- **Target Duration:** 3 minutes (180 seconds)
- **Pre-Demo Setup:** PostgreSQL running, FastAPI + `/mcp` running on `127.0.0.1:8000`, Next.js running on `127.0.0.1:3000`, and Ollama (`qwen3:4b-instruct-2507-q4_K_M`) or Groq configured.

---

## 0:00 – 0:30 | Brand & Evaluation Authentication (`/`, `/eval`)
1. Open `http://127.0.0.1:3000`. Highlight the **Royal Gold, Saffron, Midnight Navy, and Warm Ivory** visual identity and the **Genie Shield** safety summary.
2. Click **Judge / Eval Access** (`/eval`).
3. Select:
   - **Diet:** `veg`
   - **Allergens:** `peanut`
   - **City:** `Bengaluru`
   - **Budget:** `5000`
4. Click **Start Fresh Eval Session**. Explain that `POST /api/eval/token` creates a fresh isolated user and the Next.js BFF stores the bearer token strictly in an `HttpOnly` cookie (never exposed to browser JS).

---

## 0:30 – 1:10 | Discovery, Dietary Guardrails & Cart (`/restaurants`, `/restaurants/R001`)
1. Navigate to **Restaurants** (`/restaurants`). Show city/cuisine/rating/availability filters and point out that closed restaurants are clearly flagged and restaurant descriptions are rendered as untrusted plain text.
2. Open **Chaat Hub 1** (`R001`). Show veg, Jain, spice (`0–5`), and allergen badges plus the kitchen cross-contact disclaimer.
3. Add **Mysore Masala Dosa** (`D0001`, ₹343) to the cart. Open the **CartDrawer** to show backend-calculated totals and cart `version` tracking.

---

## 1:10 – 2:00 | Genie AI Workspace & Real MCP Tool Execution (`/genie`)
1. Navigate to **Genie AI** (`/genie`). Point out the user's locked constraints (`City: Bengaluru`, `Diet: veg`, `Allergens: peanut`, `Budget: ₹5000`) in the header.
2. Send: `"Find open vegetarian restaurants in Bengaluru"`.
3. Once the reply arrives, expand **MCP Tool Activity** to show the real `search_restaurants` execution against `/mcp` and PostgreSQL, with `OK` status and redacted sensitive fields.
4. Emphasize that `/genie` never calls the LLM or `/mcp` from browser JavaScript — all requests go through the authenticated BFF → FastAPI `AgentService` → Streamable HTTP `/mcp`.

---

## 2:00 – 3:00 | Checkout, Two-Stage High-Value Approval & Order Lifecycle (`/checkout`, `/orders/[id]`)
1. Open the **CartDrawer** and increase **Mysore Masala Dosa** quantity to `7` (total ₹2,401, exceeding ₹2,000), then click **Proceed to Checkout**.
2. On `/checkout`, click **Generate Order Preview** (`POST /api/orders/preview`). Note that `confirmation_id` is held only in transient memory and previewing does **not** place an order.
3. Click **Proceed to High-Value Approval** (Stage 1) to open the dedicated `> ₹2,000` dialog, check the unchecked-by-default confirmation box, and click **Confirm & Place High-Value Order** (Stage 2).
4. On `/orders/[id]`, show the persisted `PLACED` status and lifecycle timeline, then demonstrate **Cancel Order** with its confirmation dialog transitioning the order to `CANCELLED`.
