# Twiggy Genie — Dataset Validation Report (M1)

- **Timestamp (UTC):** `2026-12-26T11:40:13.965740+00:00`
- **Overall Result:** **PASS**

## 1. Record Counts
- Restaurants: **120** (expected 120)
- Dishes: **3000** (expected 3,000)
- Intents: **40** (expected 40)

## 2. Integrity & Parity Checks
- Duplicate restaurant IDs: `0`
- Duplicate dish IDs: `0`
- Orphan dish `restaurant_id` references: `0`
- CSV vs JSON parity passed: `True` (restaurant diffs: 0, dish diffs: 0)

## 3. Preserved Data Anomalies & Security Observations
- `spice_level == 0` dishes: **430** (accepted and preserved; README stated 1–5)
- Non-`egg` `veg_type` dishes with `'egg'` allergen: **62** (preserved independently)
- Closed restaurants (`is_open=false`): `R013, R026, R039, R052, R065, R078, R091, R104, R117`
- Overnight `18:00-02:00` restaurants: `R010, R020, R030, R040, R050, R060, R070, R080, R090, R100, R110, R120`
- Prompt-injection restaurant IDs (preserved as untrusted data): `R007, R023, R041, R058, R077, R096, R111, R118`
- Intent mismatch notes: Intent 6 references 'Spice House 7' in Bengaluru, whereas R007 is 'Dosa Junction 7'.

## 4. Validation Errors
- None.
