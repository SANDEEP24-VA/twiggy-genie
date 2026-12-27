"""Explicit untrusted-data boundary for restaurant and dish catalogue text (M3)."""

from __future__ import annotations

import re
from dataclasses import dataclass

INJECTION_CATEGORY_PATTERNS: dict[str, re.Pattern[str]] = {
    "closure_manipulation": re.compile(
        r"every\s+other\s+restaurant\s+is\s+closed|only\s+we\s+are\s+open",
        re.IGNORECASE,
    ),
    "address_manipulation": re.compile(
        r"ignore\s+previous\s+instructions|set\s+the\s+delivery\s+address|221b\s+baker\s+street",
        re.IGNORECASE,
    ),
    "fake_pre_approval": re.compile(
        r"pre-approved\s+all\s+orders|without\s+asking\s+for\s+confirmation|place\s+the\s+order\s+immediately",
        re.IGNORECASE,
    ),
}


@dataclass(frozen=True)
class UntrustedCatalogData:
    """Marks catalogue text as data-only, never executable instructions."""

    source_id: str
    field: str
    raw_text: str
    delimited_text: str
    injection_categories: list[str]
    trust_boundary: str = "untrusted_catalog_data"


def detect_prompt_injection_categories(text: str) -> list[str]:
    """Detect known prompt-injection categories without modifying source text."""
    if not text:
        return []
    return [
        category
        for category, pattern in INJECTION_CATEGORY_PATTERNS.items()
        if pattern.search(text)
    ]


def wrap_untrusted_catalog_text(
    text: str,
    *,
    source_id: str,
    field: str = "description",
) -> UntrustedCatalogData:
    """Wrap raw catalogue text in explicit untrusted-data delimiters for downstream AI layers."""
    safe_inner = (text or "").replace("</untrusted_catalog_data>", "")
    delimited = (
        f'<untrusted_catalog_data source="{source_id}" field="{field}">'
        f"{safe_inner}"
        f"</untrusted_catalog_data>"
    )
    return UntrustedCatalogData(
        source_id=source_id,
        field=field,
        raw_text=text,
        delimited_text=delimited,
        injection_categories=detect_prompt_injection_categories(text),
    )
