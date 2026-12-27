# Twiggy Genie — M2 Authentication & Commerce API Verification Report

- **Target PostgreSQL Database:** `twiggy_genie_m1_verify` (PostgreSQL 15 via `.env`)
- **Overall Result:** **PASS** (`29 passed, 1 warning in 30.31s`)

---

## 1. Endpoints Created
- **System:** `GET /health`
- **Auth & Profiles (M2.1):**
  - `POST /api/auth/signup`
  - `POST /api/auth/login`
  - `POST /api/auth/logout`
  - `GET /api/me`
  - `PATCH /api/me`
  - `POST /api/eval/token` (exact competition contract: `{"diet", "allergens", "city", "budget"}` → `{"token": "..."}`)
- **Discovery & Menu (M2.2):**
  - `GET /api/restaurants`
  - `GET /api/restaurants/{restaurant_id}`
  - `GET /api/restaurants/{restaurant_id}/menu`
  - `GET /api/dishes/{dish_id}`
- **Cart & Pricing (M2.3):**
  - `GET /api/cart`
  - `POST /api/cart/items`
  - `PATCH /api/cart/items/{item_id}`
  - `DELETE /api/cart/items/{item_id}`
- **Orders & Confirmations (M2.4):**
  - `POST /api/orders/preview`
  - `POST /api/orders`
  - `GET /api/orders`
  - `GET /api/orders/{order_id}`
  - `POST /api/orders/{order_id}/cancel`

## 2. Database Migrations (PostgreSQL 15)
Command: `python -m alembic -c backend/alembic.ini upgrade head`
- `0002_m2_1_auth`: `users`, `user_profiles`, `auth_tokens`
- `0003_m2_3_cart`: `carts`, `cart_items`
- `0004_m2_4_orders`: `order_confirmations`, `orders`, `order_items`, `order_events`

## 3. Authentication & Isolation Design
- **Password Hashing:** Argon2id (`argon2.PasswordHasher(type=Type.ID)`).
- **Bearer Tokens:** 32-byte `secrets.token_urlsafe(32)` opaque tokens stored only as SHA-256 hex digests (`auth_tokens.token_hash`) with `expires_at` and `revoked_at`.
- **Per-User Isolation:** Protected endpoints derive `user_id` exclusively from `Authorization: Bearer` via `get_current_user`; client-supplied `user_id` parameters are never accepted.
- **Eval Token:** `POST /api/eval/token` creates a fresh isolated evaluation user on every call across all 4 diets (`veg`, `jain`, `eggetarian`, `nonveg`) and all 6 cities, returning `{"token": "..."}`.

## 4. Commerce, ETA & Guardrail Behaviour
- **Operating Hours:** Evaluated in `Asia/Kolkata` (`IST`), including overnight wrap-around (`18:00-02:00`); closed restaurants (`is_open=false` or outside hours) are rejected at cart add, preview, and placement.
- **ETA:** `prep_minutes + max(5, round((haversine_km / 25.0) * 60))` using saved user coordinates when present, or documented dataset city centroids (`CITY_REFERENCE_COORDS`).
- **Pricing:** `total = sum(unit_price * quantity)` with no invented delivery fees, taxes, or discounts.
- **Safety Engine:** Enforces `veg`, `jain` (`veg` + `jain_friendly=true`), `eggetarian` (`veg`/`egg`), `nonveg`, and independent allergen exclusions (failing safely on unknown allergens).
- **Order Confirmation Security:** Separate `preview` and `place` steps using single-use, time-limited, user-owned, cart-version-locked `confirmation_id` with atomic `UPDATE ... WHERE consumed_at IS NULL` claim and `> ₹2,000` explicit confirmation gate.
- **Lifecycle & Simulator:** `PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED` with `OrderSimulatorService.tick()` and cancellation restricted to `PLACED` and `ACCEPTED`.

## 5. Test Results
Command: `python -m pytest backend/tests -v`
- **29 passed in 30.31s** (`0` failed, `0` skipped):
  - `test_m1_dataset_and_seed.py`: 13 passed (including live PostgreSQL `twiggy_genie_m1_verify` check)
  - `test_m2_1_auth.py`: 5 passed
  - `test_m2_2_discovery.py`: 4 passed
  - `test_m2_3_cart.py`: 4 passed
  - `test_m2_4_orders.py`: 3 passed

## 6. Security Checks
- No hardcoded secrets or credentials printed.
- Restaurant `description` fields remain raw in PostgreSQL, tagged `untrusted_catalog_data`, and cannot alter delivery addresses, restaurant availability, or confirmation requirements.
- Cross-user access to profiles, carts, confirmations, and orders is blocked (`403`/`404`).

## 7. Known Limitations (Scope of M2)
- Remote MCP endpoint (`/mcp`) and Groq AI orchestration are deferred to **M3** and **M4**.
- `OrderSimulatorService.tick()` is currently a backend service method for deterministic integration tests (not exposed as an unauthenticated HTTP endpoint).

## 8. Exact Local Startup Instructions
```powershell
python -m alembic -c backend/alembic.ini upgrade head
python scripts/seed_database.py
python -m uvicorn backend.app.main:app --reload --port 8000
```
