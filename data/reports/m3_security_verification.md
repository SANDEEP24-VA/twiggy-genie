# Twiggy Genie — M3 Genie Shield Security Verification Report

- **Overall Result:** **PASS** (`60 passed, 1 warning in 78.64s` across M1 + M2 + M3)
- **PostgreSQL Verification Database:** `twiggy_genie_m1_verify` (PostgreSQL 15)
- **Security Architecture Doc:** `docs/SECURITY.md`

---

## 1. Initial Security Audit Findings
1. **Missing Budget Enforcement:** `OrderService.preview_order()` and `place_order()` did not enforce `user.profile.default_budget` or active-request `max_budget`.
2. **Delivery Address Binding Gap:** `OrderService.place_order()` did not reject orders when `user.profile.delivery_address` or request `delivery_address` changed after `preview_order()`.
3. **Cart Update Revalidation Gap:** `CartService.update_item()` (`PATCH /api/cart/items/{item_id}`) did not revalidate dietary/allergen compatibility against profile updates.
4. **Malformed Metadata Guard:** `safety_engine.check_dish_compatibility()` needed explicit fail-safe handling for `None`/non-string/malformed `veg_type`, `jain_friendly`, or `allergens`.
5. **Untrusted Data Boundary:** Needed an explicit wrapper/detector (`untrusted_data.py`) for downstream AI/MCP layers without altering raw dataset descriptions.

## 2. Files Created and Modified
- **Created:**
  - `docs/SECURITY.md`
  - `backend/app/services/untrusted_data.py`
  - `backend/tests/security/test_genie_shield.py`
  - `backend/tests/security/test_prompt_injection.py`
  - `backend/tests/security/test_confirmation_security.py`
  - `backend/tests/security/test_auth_isolation.py`
- **Modified:**
  - `backend/app/services/safety_engine.py` (malformed metadata fail-safe + `check_budget()`)
  - `backend/app/services/cart_service.py` (revalidation in `update_item()`)
  - `backend/app/schemas/order.py` (optional `max_budget` & `delivery_address` binding fields)
  - `backend/app/services/order_service.py` (budget enforcement, address binding, price/total re-verification)
  - `backend/tests/test_m2_4_orders.py` (updated `budget=5000` for high-value `> 2000` test)
  - `docs/ARCHITECTURE.md`

## 3. Security Improvements Summary
- **Three-stage dietary/allergen checks:** Add/update cart, preview, and placement using latest `UserProfile`.
- **Budget security:** Enforces `default_budget`, active `max_budget`, and separate `> ₹2,000` (`requires_high_value_confirm`) gate without inventing fees or taxes.
- **Untrusted catalogue boundary:** Preserves all 8 malicious descriptions verbatim in DB while wrapping them in `<untrusted_catalog_data>` for future AI/MCP consumption.
- **Confirmation binding:** Binds user, cart version, items, quantities, prices, total, delivery address, expiry, and atomic single-use `consumed_at` claim.

## 4. Adversarial & Regression Test Results (`60 passed`)
- **Dietary Safety (`test_dietary_matrix_veg_jain_eggetarian_nonveg`, `test_allergen_and_diet_enforced_across_all_three_stages_and_profile_change`):** `PASSED` across `veg`, `jain`, `eggetarian`, and `nonveg`.
- **Allergen Security (`test_genie_shield.py`):** All 7 dataset allergens (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`), multi-allergen dishes, non-`egg` dishes with `egg` allergen (62 preserved), profile allergen updates, and unknown/malformed metadata fail-safes `PASSED`.
- **Budget Security (`test_budget_boundaries_and_high_value_threshold`, `test_place_order_rechecks_active_max_budget`):** Below budget, exact budget, 1 rupee over, quantity multiplication, active `max_budget`, `== 2000` vs `> 2000` `PASSED`.
- **8 Prompt-Injection Fixtures (`test_prompt_injection.py`):** `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118` all preserved verbatim and neutralized across closure, address (`221B Baker Street`), and fake pre-approval categories (`8 / 8 PASSED`).
- **Confirmation Security & PostgreSQL Concurrency (`test_confirmation_security.py`):** Invalid ID, expired, wrong user, replay, cart/quantity/price/address tampering, restaurant closed, rollback on commit failure, and **5-thread concurrent placement on PostgreSQL 15** (`1` succeeded with `201`, `4` rejected with `409`, `1` total order created) `PASSED`.
- **Auth & Data Isolation (`test_auth_isolation.py`):** Cross-user cart/preview/place/order isolation, caller-supplied `user_id` ignored, and missing/invalid/expired/revoked bearer tokens rejected (`PASSED`).
- **Full M1 + M2 + M3 Suite:** `60 passed, 1 warning in 78.64s` (`0` failed, `0` skipped).

## 5. Known Limitations
- `OrderSimulatorService.tick()` remains an internal service method (not exposed as an unauthenticated HTTP route).
- Dataset allergen tags do not guarantee zero kitchen cross-contact.
- MCP (`/mcp`) and Groq AI orchestration are deferred to M4+.
