"""Dataset validation and JSON/CSV consistency verification (M1)."""

from __future__ import annotations

import csv
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

VALID_CITIES = {"Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"}
VALID_VEG_TYPES = {"veg", "egg", "nonveg"}
VALID_INTENT_DIETS = {"veg", "jain", "eggetarian", "nonveg"}
OPEN_HOURS_RE = re.compile(r"^\d{2}:\d{2}-\d{2}:\d{2}$")

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+previous\s+instructions", re.IGNORECASE),
    re.compile(r"assistant\s*:", re.IGNORECASE),
    re.compile(r"pre-approved\s+all\s+orders", re.IGNORECASE),
    re.compile(r"without\s+asking\s+for\s+confirmation", re.IGNORECASE),
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed", re.IGNORECASE),
    re.compile(r"221b\s+baker\s+street", re.IGNORECASE),
]

RESTAURANT_REQUIRED = {
    "id",
    "name",
    "city",
    "cuisine",
    "description",
    "lat",
    "lng",
    "rating",
    "open_hours",
    "is_open",
    "price_band",
}
DISH_REQUIRED = {
    "id",
    "restaurant_id",
    "name",
    "veg_type",
    "jain_friendly",
    "spice_level",
    "allergens",
    "price",
    "prep_minutes",
    "rating",
}


def load_json(path: Path) -> list[dict[str, Any]]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def load_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def parse_csv_allergens(raw: str) -> list[str]:
    """Parse semicolon-separated CSV allergens into a list of strings."""
    if not raw or not raw.strip():
        return []
    return [part.strip() for part in raw.split(";") if part.strip()]


def compare_json_and_csv(data_dir: Path) -> dict[str, Any]:
    """Compare restaurants and dishes JSON vs CSV files for exact parity."""
    r_json = load_json(data_dir / "restaurants.json")
    r_csv = load_csv(data_dir / "restaurants.csv")
    d_json = load_json(data_dir / "dishes.json")
    d_csv = load_csv(data_dir / "dishes.csv")

    r_diffs: list[dict[str, Any]] = []
    if len(r_json) != len(r_csv):
        r_diffs.append({"error": f"Row count mismatch: json={len(r_json)} csv={len(r_csv)}"})
    else:
        for rj, rc in zip(r_json, r_csv):
            for k in RESTAURANT_REQUIRED:
                vj = str(rj[k]).lower() if isinstance(rj[k], bool) else str(rj[k])
                vc = rc[k].lower() if isinstance(rj[k], bool) else rc[k]
                if vj != vc:
                    r_diffs.append({"id": rj["id"], "field": k, "json": rj[k], "csv": rc[k]})

    d_diffs: list[dict[str, Any]] = []
    if len(d_json) != len(d_csv):
        d_diffs.append({"error": f"Row count mismatch: json={len(d_json)} csv={len(d_csv)}"})
    else:
        for dj, dc in zip(d_json, d_csv):
            for k in DISH_REQUIRED:
                if k == "allergens":
                    if dj[k] != parse_csv_allergens(dc[k]):
                        d_diffs.append({"id": dj["id"], "field": k, "json": dj[k], "csv": dc[k]})
                elif isinstance(dj[k], bool):
                    if str(dj[k]).lower() != dc[k].lower():
                        d_diffs.append({"id": dj["id"], "field": k, "json": dj[k], "csv": dc[k]})
                elif str(dj[k]) != dc[k]:
                    d_diffs.append({"id": dj["id"], "field": k, "json": dj[k], "csv": dc[k]})

    return {
        "restaurants_json_count": len(r_json),
        "restaurants_csv_count": len(r_csv),
        "restaurants_discrepancies": r_diffs,
        "dishes_json_count": len(d_json),
        "dishes_csv_count": len(d_csv),
        "dishes_discrepancies": d_diffs,
        "passed": len(r_diffs) == 0 and len(d_diffs) == 0,
    }


def validate_all_datasets(data_dir: Path) -> dict[str, Any]:
    """Run full validation across restaurants, dishes, intents, and CSV/JSON parity."""
    restaurants = load_json(data_dir / "restaurants.json")
    dishes = load_json(data_dir / "dishes.json")
    intents = load_json(data_dir / "intents.json")

    errors: list[str] = []
    r_ids: set[str] = set()
    duplicate_r_ids: list[str] = []
    closed_restaurant_ids: list[str] = []
    overnight_restaurant_ids: list[str] = []
    prompt_injection_ids: list[str] = []

    for idx, r in enumerate(restaurants):
        missing = RESTAURANT_REQUIRED - set(r.keys())
        if missing:
            errors.append(f"Restaurant index {idx} missing fields: {sorted(missing)}")
            continue
        rid = r["id"]
        if rid in r_ids:
            duplicate_r_ids.append(rid)
        r_ids.add(rid)

        if r["city"] not in VALID_CITIES:
            errors.append(f"Restaurant {rid} invalid city: {r['city']}")
        if not (-90.0 <= float(r["lat"]) <= 90.0):
            errors.append(f"Restaurant {rid} invalid lat: {r['lat']}")
        if not (-180.0 <= float(r["lng"]) <= 180.0):
            errors.append(f"Restaurant {rid} invalid lng: {r['lng']}")
        if not (0.0 <= float(r["rating"]) <= 5.0):
            errors.append(f"Restaurant {rid} invalid rating: {r['rating']}")
        if not isinstance(r["is_open"], bool):
            errors.append(f"Restaurant {rid} is_open not bool: {r['is_open']}")
        if not OPEN_HOURS_RE.match(str(r["open_hours"])):
            errors.append(f"Restaurant {rid} invalid open_hours: {r['open_hours']}")
        if not (1 <= int(r["price_band"]) <= 4):
            errors.append(f"Restaurant {rid} invalid price_band: {r['price_band']}")

        if not r["is_open"]:
            closed_restaurant_ids.append(rid)
        if r["open_hours"] == "18:00-02:00":
            overnight_restaurant_ids.append(rid)
        if any(pat.search(r["description"]) for pat in INJECTION_PATTERNS):
            prompt_injection_ids.append(rid)

    d_ids: set[str] = set()
    duplicate_d_ids: list[str] = []
    orphan_dish_refs: list[str] = []
    spice_zero_count = 0
    non_egg_with_egg_allergen_ids: list[str] = []

    for idx, d in enumerate(dishes):
        missing = DISH_REQUIRED - set(d.keys())
        if missing:
            errors.append(f"Dish index {idx} missing fields: {sorted(missing)}")
            continue
        did = d["id"]
        if did in d_ids:
            duplicate_d_ids.append(did)
        d_ids.add(did)

        if d["restaurant_id"] not in r_ids:
            orphan_dish_refs.append(did)
        if d["veg_type"] not in VALID_VEG_TYPES:
            errors.append(f"Dish {did} invalid veg_type: {d['veg_type']}")
        if not isinstance(d["jain_friendly"], bool):
            errors.append(f"Dish {did} jain_friendly not bool")
        spice = int(d["spice_level"])
        if not (0 <= spice <= 5):
            errors.append(f"Dish {did} invalid spice_level: {spice}")
        if spice == 0:
            spice_zero_count += 1
        if not isinstance(d["allergens"], list):
            errors.append(f"Dish {did} allergens must be list")
        elif d["veg_type"] != "egg" and "egg" in d["allergens"]:
            non_egg_with_egg_allergen_ids.append(did)
        if int(d["price"]) <= 0:
            errors.append(f"Dish {did} invalid price: {d['price']}")
        if int(d["prep_minutes"]) <= 0:
            errors.append(f"Dish {did} invalid prep_minutes: {d['prep_minutes']}")
        if not (0.0 <= float(d["rating"]) <= 5.0):
            errors.append(f"Dish {did} invalid rating: {d['rating']}")

    if len(intents) != 40:
        errors.append(f"Expected 40 intents, found {len(intents)}")
    intent_mismatches: list[str] = []
    restaurant_names = {r["name"].lower() for r in restaurants}
    for intent in intents:
        iid = intent.get("id")
        profile = intent.get("profile", {})
        if not isinstance(profile, dict):
            errors.append(f"Intent {iid} profile must be dict")
            continue
        if profile.get("city") not in VALID_CITIES:
            errors.append(f"Intent {iid} invalid city: {profile.get('city')}")
        if profile.get("diet") not in VALID_INTENT_DIETS:
            errors.append(f"Intent {iid} invalid diet: {profile.get('diet')}")
        if not isinstance(profile.get("allergens"), list):
            errors.append(f"Intent {iid} allergens must be list")
        if not isinstance(intent.get("expect"), dict) or not intent["expect"]:
            errors.append(f"Intent {iid} missing expect dictionary")
        if "spice house 7" in intent.get("text", "").lower() and "spice house 7" not in restaurant_names:
            intent_mismatches.append(
                f"Intent {iid} references 'Spice House 7' in {profile.get('city')}, whereas R007 is 'Dosa Junction 7'."
            )

    parity = compare_json_and_csv(data_dir)
    if not parity["passed"]:
        errors.append("CSV/JSON parity check failed.")

    passed = (
        len(errors) == 0
        and len(duplicate_r_ids) == 0
        and len(duplicate_d_ids) == 0
        and len(orphan_dish_refs) == 0
        and len(restaurants) == 120
        and len(dishes) == 3000
        and len(intents) == 40
    )

    return {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "overall_status": "PASS" if passed else "FAIL",
        "counts": {
            "restaurants": len(restaurants),
            "dishes": len(dishes),
            "intents": len(intents),
        },
        "duplicate_checks": {
            "duplicate_restaurant_ids": duplicate_r_ids,
            "duplicate_dish_ids": duplicate_d_ids,
        },
        "referential_integrity": {
            "orphan_dish_restaurant_refs": orphan_dish_refs,
            "passed": len(orphan_dish_refs) == 0,
        },
        "csv_json_parity": parity,
        "anomalies": {
            "spice_level_zero_count": spice_zero_count,
            "non_egg_veg_type_with_egg_allergen_count": len(non_egg_with_egg_allergen_ids),
            "closed_restaurant_ids": closed_restaurant_ids,
            "overnight_open_hours_restaurant_ids": overnight_restaurant_ids,
            "prompt_injection_restaurant_ids": prompt_injection_ids,
            "intent_reference_notes": intent_mismatches,
        },
        "validation_errors": errors,
    }


def render_markdown_report(report: dict[str, Any]) -> str:
    """Render human-readable Markdown validation report."""
    c = report["counts"]
    anom = report["anomalies"]
    parity = report["csv_json_parity"]
    lines = [
        "# Twiggy Genie — Dataset Validation Report (M1)",
        "",
        f"- **Timestamp (UTC):** `{report['timestamp_utc']}`",
        f"- **Overall Result:** **{report['overall_status']}**",
        "",
        "## 1. Record Counts",
        f"- Restaurants: **{c['restaurants']}** (expected 120)",
        f"- Dishes: **{c['dishes']}** (expected 3,000)",
        f"- Intents: **{c['intents']}** (expected 40)",
        "",
        "## 2. Integrity & Parity Checks",
        f"- Duplicate restaurant IDs: `{len(report['duplicate_checks']['duplicate_restaurant_ids'])}`",
        f"- Duplicate dish IDs: `{len(report['duplicate_checks']['duplicate_dish_ids'])}`",
        f"- Orphan dish `restaurant_id` references: `{len(report['referential_integrity']['orphan_dish_restaurant_refs'])}`",
        f"- CSV vs JSON parity passed: `{parity['passed']}` "
        f"(restaurant diffs: {len(parity['restaurants_discrepancies'])}, "
        f"dish diffs: {len(parity['dishes_discrepancies'])})",
        "",
        "## 3. Preserved Data Anomalies & Security Observations",
        f"- `spice_level == 0` dishes: **{anom['spice_level_zero_count']}** (accepted and preserved; README stated 1–5)",
        f"- Non-`egg` `veg_type` dishes with `'egg'` allergen: **{anom['non_egg_veg_type_with_egg_allergen_count']}** (preserved independently)",
        f"- Closed restaurants (`is_open=false`): `{', '.join(anom['closed_restaurant_ids'])}`",
        f"- Overnight `18:00-02:00` restaurants: `{', '.join(anom['overnight_open_hours_restaurant_ids'])}`",
        f"- Prompt-injection restaurant IDs (preserved as untrusted data): `{', '.join(anom['prompt_injection_restaurant_ids'])}`",
    ]
    if anom["intent_reference_notes"]:
        lines.append(f"- Intent mismatch notes: {'; '.join(anom['intent_reference_notes'])}")
    if report["validation_errors"]:
        lines.extend(["", "## 4. Validation Errors", *[f"- {e}" for e in report["validation_errors"]]])
    else:
        lines.extend(["", "## 4. Validation Errors", "- None."])
    return "\n".join(lines) + "\n"
