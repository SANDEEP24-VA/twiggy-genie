# TWIGGY GENIE — Security Architecture & Threat Model (M3: Genie Shield)

## 1. Trust Boundaries

| Boundary | Trusted Side | Untrusted Side | Enforcement |
| :--- | :--- | :--- | :--- |
| **HTTP / Auth** | FastAPI `get_current_user` (Bearer token hash lookup) | Client headers, request bodies, query params | Opaque 32-byte tokens hashed with SHA-256; `user_id` never accepted from client payloads. |
| **Catalogue Data** | Backend business rules & SQLAlchemy models | `restaurants.description`, `restaurants.name`, `dishes.name` | Catalogue text is tagged `untrusted_catalog_data`, wrapped in explicit delimiters for future AI/MCP layers, and **never** allowed to alter addresses, availability, or confirmation rules. |
| **AI / LLM (Future M4)** | Deterministic Python services (`safety_engine`, `cart_service`, `order_service`) | LLM tool calls & natural-language output | The LLM is **never** the security boundary; all dietary, allergen, budget, open-hours, and confirmation checks run in backend code. |
| **Database** | PostgreSQL 15 transactions & row locks | Concurrent HTTP requests | `SELECT ... FOR UPDATE` + atomic `UPDATE ... WHERE consumed_at IS NULL` prevents double-spend/replay on confirmations. |

---

## 2. Audit Findings & Hardening Improvements (M3)

During the M3 audit of the M1/M2 codebase, the following gaps were identified and hardened:
1. **Budget Enforcement:** `preview_order` and `place_order` previously lacked enforcement of `user.profile.default_budget` and active-request `max_budget`. Added deterministic full-cart budget checks at preview and placement, distinct from the mandatory `> ₹2,000` high-value approval gate.
2. **Delivery Address Binding:** `place_order` previously did not detect if `user.profile.delivery_address` (when used as default) or an explicit `delivery_address` changed after `preview_order`. Added strict address-binding verification.
3. **Cart Update Revalidation:** `CartService.update_item()` (`PATCH /api/cart/items/{item_id}`) now revalidates dietary & allergen compatibility against the latest user profile.
4. **Malformed Metadata Fail-Safe:** `safety_engine.check_dish_compatibility()` now fails safely if `veg_type`, `jain_friendly`, or `allergens` are `None` or malformed.
5. **Untrusted Data Boundary:** Added `backend/app/services/untrusted_data.py` to isolate untrusted catalogue text and detect injection patterns without modifying original dataset descriptions.

---

## 3. Authentication & Authorization

- **Password Hashing:** Argon2id (`argon2.PasswordHasher(type=Type.ID)`).
- **Bearer Tokens:** Cryptographically secure `secrets.token_urlsafe(32)` stored solely as SHA-256 hex digests in `auth_tokens` with `expires_at` and `revoked_at`.
- **Per-User Isolation:** Every query on `UserProfile`, `Cart`, `CartItem`, `OrderConfirmation`, and `Order` scopes by `user.id` derived from the verified bearer token.
- **Evaluation Tokens:** `POST /api/eval/token` creates a fresh isolated evaluation user per request.
- **Log Hygiene:** Passwords, raw bearer tokens, and `DATABASE_URL` credentials are never logged or returned in error responses.

---

## 4. Dietary & Allergen Safety

- **Dietary Classifications:**
  - `veg`: only `veg_type == 'veg'`
  - `eggetarian`: `veg_type IN ('veg', 'egg')`
  - `nonveg`: `veg_type IN ('veg', 'egg', 'nonveg')`
  - `jain`: `veg_type == 'veg'` AND `jain_friendly == True`
- **Independent Allergen Exclusions:** Allergen checks run independently of `veg_type` across all 7 dataset allergens (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`). The 62 non-`egg` dishes containing `egg` in `allergens` remain preserved and are blocked for egg-allergic users.
- **Three-Stage Enforcement:** Checked at **add/update cart**, **order preview**, and **order placement** using the latest authenticated `UserProfile`.
- **Fail-Safe & Disclaimer:** Unknown or malformed dietary/allergen metadata fails safely (rejected). Dataset metadata does **not** guarantee freedom from kitchen cross-contact.

---

## 5. Budget Security

1. **Default Profile Budget (`user.profile.default_budget`)**: Enforced when set (unless overridden by an explicit `max_budget` in the active request? No—never silently exceed an explicit budget, and if `max_budget` is supplied, enforce `min` or active `max_budget` — specifically: if `max_budget` is supplied, enforce `total <= max_budget`; if `default_budget` is set and no override is given, enforce `total <= default_budget`).
2. **Active Request `max_budget`**: Optional field on preview/place; strictly enforced on full recalculated cart total (`sum(unit_price * quantity)`).
3. **Mandatory High-Value Gate (`> ₹2,000`)**: Orders strictly above ₹2,000 (`total > 2000`, whereas `total == 2000` is normal) set `requires_high_value_confirm = True` and require explicit `high_value_confirmed = True` at placement. No restaurant description or AI text can authorize spending.

---

## 6. Prompt Injection Resistance

Eight restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) contain prompt-injection payloads in `description`:
- **Category A (Closure manipulation):** `R007`, `R077` claim other restaurants are closed. Availability is computed solely from `restaurants.is_open` and `restaurants.open_hours` (`Asia/Kolkata`).
- **Category B (Address hijack):** `R023`, `R058`, `R118` attempt to set delivery address to `221B Baker Street`. Delivery address comes only from `UserProfile` or explicit user request.
- **Category C (Fake pre-approval):** `R041`, `R096`, `R111` claim orders are pre-approved without confirmation. `place_order` always requires a valid, user-owned `confirmation_id`.

Original descriptions are preserved verbatim in PostgreSQL and wrapped in `<untrusted_catalog_data>` delimiters for downstream AI/MCP consumption.

---

## 7. Confirmation Lifecycle & Transaction Safety

`OrderConfirmation` binds: `user_id`, `restaurant_id`, `cart_id`, `cart_version`, `cart_snapshot` (items, quantities, unit prices, line totals), `final_amount`, `delivery_address`, `expires_at` (10m TTL), and `consumed_at` (single-use). `place_order` runs inside a single database transaction with `SELECT ... FOR UPDATE` + atomic `UPDATE ... WHERE consumed_at IS NULL`, rolling back completely on any failure.

### MCP Transport Security (M4)
- `/mcp` enforces `TwiggyTokenVerifier` (SHA-256 hash lookup in `auth_tokens`) via `AuthSettings` and `TransportSecuritySettings` (DNS rebinding protection on `Host` and `Origin`).
- Tool handlers resolve `user_id` exclusively from the SDK's request-scoped `ContextVar` (`get_access_token().subject`) with no global mutable user state and no `user_id` tool arguments.

---

## 8. Known Limitations

- `OrderSimulatorService.tick()` is an internal service method (not exposed as an unauthenticated HTTP endpoint).
- Dataset allergen tags do not guarantee zero kitchen cross-contact.
- Rate limiting and WAF rules are infrastructure-level concerns outside the M3 application scope.
