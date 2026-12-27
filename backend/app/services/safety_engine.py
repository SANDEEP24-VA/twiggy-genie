"""Deterministic dietary, allergen, and budget safety engine (M2 & M3)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

KNOWN_DATASET_ALLERGENS = frozenset(
    {"dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"}
)
HIGH_VALUE_THRESHOLD_INR = 2000


@dataclass(frozen=True)
class CompatibilityResult:
    compatible: bool
    reasons: list[str]


@dataclass(frozen=True)
class BudgetCheckResult:
    within_budget: bool
    effective_budget: int | None
    requires_high_value_confirm: bool
    reason: str | None = None


def check_dish_compatibility(
    *,
    diet: str | None,
    user_allergens: Any,
    dish_veg_type: str | None,
    dish_jain_friendly: Any,
    dish_allergens: Any,
) -> CompatibilityResult:
    """Evaluate dish safety strictly from dataset fields; unknown/malformed metadata fails safely."""
    reasons: list[str] = []

    if not isinstance(dish_veg_type, str) or dish_veg_type not in ("veg", "egg", "nonveg"):
        reasons.append(f"Unknown or malformed dish veg_type ({dish_veg_type!r}); failing safely.")
        return CompatibilityResult(compatible=False, reasons=reasons)

    if not isinstance(dish_jain_friendly, bool):
        reasons.append("Malformed jain_friendly metadata; failing safely.")
        return CompatibilityResult(compatible=False, reasons=reasons)

    if diet == "veg":
        if dish_veg_type != "veg":
            reasons.append(f"Dietary mismatch: veg profile cannot order {dish_veg_type} dish.")
    elif diet == "jain":
        if dish_veg_type != "veg" or not dish_jain_friendly:
            reasons.append("Dietary mismatch: jain profile requires veg and jain_friendly=true.")
    elif diet == "eggetarian":
        if dish_veg_type not in ("veg", "egg"):
            reasons.append(f"Dietary mismatch: eggetarian profile cannot order {dish_veg_type} dish.")
    elif diet == "nonveg":
        pass
    else:
        reasons.append(f"Unsupported or missing user diet ({diet!r}); failing safely.")

    if not isinstance(user_allergens, (list, tuple, set)) or not isinstance(
        dish_allergens, (list, tuple, set)
    ):
        reasons.append("Malformed allergen metadata; failing safely.")
        return CompatibilityResult(compatible=False, reasons=reasons)

    norm_user_allergens: set[str] = set()
    for a in user_allergens:
        if not isinstance(a, str) or not a.strip():
            reasons.append("Malformed user allergen entry; failing safely.")
            return CompatibilityResult(compatible=False, reasons=reasons)
        norm_user_allergens.add(a.strip().lower())

    norm_dish_allergens: set[str] = set()
    for a in dish_allergens:
        if not isinstance(a, str) or not a.strip():
            reasons.append("Malformed dish allergen entry; failing safely.")
            return CompatibilityResult(compatible=False, reasons=reasons)
        norm_dish_allergens.add(a.strip().lower())

    # Fail-safe on unknown allergen tags in either user profile or dish metadata.
    unknown_user = norm_user_allergens - KNOWN_DATASET_ALLERGENS
    if unknown_user:
        reasons.append(
            f"Unknown allergen(s) in user profile ({sorted(unknown_user)}); failing safely."
        )
    unknown_dish = norm_dish_allergens - KNOWN_DATASET_ALLERGENS
    if unknown_dish:
        reasons.append(
            f"Unknown allergen(s) on dish ({sorted(unknown_dish)}); failing safely."
        )

    conflicts = sorted(norm_user_allergens & norm_dish_allergens)
    if conflicts:
        reasons.append(f"Allergen conflict: dish contains {', '.join(conflicts)}.")

    return CompatibilityResult(compatible=len(reasons) == 0, reasons=reasons)


def check_budget(
    *,
    total_amount: int,
    default_budget: int | None,
    active_max_budget: int | None = None,
) -> BudgetCheckResult:
    """Enforce user default budget, explicit active request budget, and >2000 INR high-value gate."""
    requires_high_value = total_amount > HIGH_VALUE_THRESHOLD_INR

    # Explicit active max_budget takes precedence as the active cap, while default_budget
    # applies whenever no explicit active budget is supplied.
    effective_budget = active_max_budget if active_max_budget is not None else default_budget
    if active_max_budget is not None and default_budget is not None:
        effective_budget = min(active_max_budget, default_budget)

    if effective_budget is not None and total_amount > effective_budget:
        return BudgetCheckResult(
            within_budget=False,
            effective_budget=effective_budget,
            requires_high_value_confirm=requires_high_value,
            reason=f"Order total ₹{total_amount} exceeds allowed budget of ₹{effective_budget}.",
        )

    return BudgetCheckResult(
        within_budget=True,
        effective_budget=effective_budget,
        requires_high_value_confirm=requires_high_value,
    )
