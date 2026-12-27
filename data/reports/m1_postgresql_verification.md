# Twiggy Genie — M1 Independent PostgreSQL Verification Report

- **Target Verification Database:** `twiggy_genie_m1_verify` (PostgreSQL 15, created via `postgres` maintenance database; existing databases untouched)
- **Configuration Source:** `.env` via `pydantic-settings` (`Settings`); no credentials printed or committed
- **Overall Result:** **PASS**

---

## 1. Migration Result (`Alembic`)
Command: `python -m alembic -c backend/alembic.ini upgrade head`
- **Status:** **PASS**
- **Applied Revision:** `0001_m1_catalog` (`M1 catalog tables: restaurants, dishes, dish_allergens`)
- **Verified Tables:** `['alembic_version', 'dish_allergens', 'dishes', 'restaurants']`

## 2. PostgreSQL Connection & Schema Constraints
- **Connection:** Succeeded via `psycopg` and SQLAlchemy 2.0 using `.env` configuration.
- **Primary Keys:**
  - `restaurants`: `['id']`
  - `dishes`: `['id']`
  - `dish_allergens`: `['dish_id', 'allergen']`
- **Foreign Keys:**
  - `dishes.restaurant_id -> restaurants.id` (`ON DELETE CASCADE`)
  - `dish_allergens.dish_id -> dishes.id` (`ON DELETE CASCADE`)
- **Check Constraints:**
  - `restaurants`: `ck_restaurants_price_band`, `ck_restaurants_rating`
  - `dishes`: `ck_dishes_prep_minutes`, `ck_dishes_price`, `ck_dishes_rating`, `ck_dishes_spice_level` (`0..5`), `ck_dishes_veg_type`
- **`DishAllergen` Relationship:** Verified eager loading via `selectinload(Dish.allergen_links)` and `dish.allergens` property.

## 3. Seeding & Idempotency Results
Command: `python scripts/seed_database.py` (executed twice)
- **First Seed Result:** `Seed complete: {'restaurants_total': 120, 'dishes_total': 3000}` (exit code `0`)
- **Second Seed Result:** `Seed complete: {'restaurants_total': 120, 'dishes_total': 3000}` (exit code `0`, 0 duplicates created)

## 4. Database Verification Counts & Integrity
Queried directly against `twiggy_genie_m1_verify`:
- `restaurants`: **120** (`120` unique IDs)
- `dishes`: **3000** (`3000` unique IDs)
- `dish_allergens`: **3133** associations (exact 1:1 set match with `dishes.json`)
- Orphan `dish.restaurant_id` references: **0**
- `spice_level = 0` dishes preserved: **430**
- Malicious restaurant descriptions preserved verbatim: **8 / 8** (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`)
- Closed restaurant flags (`is_open = false`) preserved: **9 / 9** (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`)

## 5. Application Startup Result
Started FastAPI via `uvicorn backend.app.main:app --host 127.0.0.1 --port 8011`:
- `GET /health` → `200 OK`: `{"status": "ok", "database": "connected", "restaurants_count": 120, "dishes_count": 3000}`
- `GET /openapi.json` → `200 OK`: `title="Twiggy Genie API"`, `paths=["/health"]`
- Server terminated cleanly after verification; `get_db()` closes sessions in `finally: db.close()` using a cached singleton SQLAlchemy `Engine`.

## 6. Pytest Regression & PostgreSQL Integration Results
Command: `python -m pytest backend/tests/test_m1_dataset_and_seed.py -v`
- **Result:** **13 passed, 1 warning in 14.51s** (`0` failed, `0` skipped)
  - Tests `test_01` through `test_12`: SQLite-isolated dataset & idempotency regression suite (`PASSED`)
  - Test `test_13_postgresql_live_database_and_health_endpoint`: Live PostgreSQL `twiggy_genie_m1_verify` + `/health` `TestClient` check (`PASSED`)

## 7. Issues Discovered & Fixes Applied During Verification
1. **Unencoded `@` in `DATABASE_URL` password:** `sqlalchemy.engine.make_url` failed to resolve host when the password in `.env` contained `@`. **Fix:** Added a `@field_validator("database_url", mode="before")` in `backend/app/database/config.py` that percent-encodes `@` in the userinfo password segment without modifying `.env`.
2. **Alembic `KeyError: 'qualname'` & `%` interpolation:** `backend/alembic.ini` lacked `qualname` on `[logger_sqlalchemy]` and `[logger_alembic]`, and `engine_from_config` would fail on `%40` in `ConfigParser`. **Fix:** Added `qualname` entries in `backend/alembic.ini` and switched `run_migrations_online()` in `backend/alembic/env.py` to `create_engine(get_url(), poolclass=pool.NullPool)`.
3. **Engine-per-request in `get_db()`:** `get_session_factory()` previously called `build_engine()` on every request. **Fix:** Added `@lru_cache` `get_default_engine()` in `backend/app/database/session.py` so connection pools are reused and sessions return cleanly on `db.close()`.

## 8. Remaining Limitations (Expected for M1 Scope)
- Only M1 catalog models (`restaurants`, `dishes`, `dish_allergens`) and `/health` are implemented; M2–M6 features (users, `/api/eval/token`, carts, confirmations, `/mcp`, Groq orchestrator, Next.js UI) are intentionally not started yet.
- `StarletteDeprecationWarning` in `fastapi.testclient` (`httpx` vs `httpx2` upstream warning) appears during `TestClient` runs and is non-blocking.
