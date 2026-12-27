"""Deterministic order-consent and high-value approval controller (M5)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

# Clear, unambiguous affirmative patterns for explicit order authorization.
_CLEAR_AFFIRMATIVE_PATTERNS = [
    re.compile(r"^\s*(yes|yep|yeah)\s*[,!]?\s*(please\s+)?(place|confirm|submit|go\s+ahead\s+with)\s+(the\s+|this\s+|my\s+)?(order|high[- ]value\s+order)\b", re.IGNORECASE),
    re.compile(r"^\s*(confirm|place)\s+(the\s+|this\s+|my\s+)?(order|high[- ]value\s+order)\b", re.IGNORECASE),
    re.compile(r"^\s*i\s+confirm(\s+this|\s+the)?\s+(order|high[- ]value\s+order|above\s+2000)\b", re.IGNORECASE),
    re.compile(r"^\s*yes\s*[,!]?\s*confirm\s*\.?\s*$", re.IGNORECASE),
    re.compile(r"^\s*confirm\s*\.?\s*$", re.IGNORECASE),
    re.compile(r"^\s*yes\s+place\s+it\s*\.?\s*$", re.IGNORECASE),
]

# Vague acknowledgments that MUST NOT authorize an order.
_VAGUE_PATTERNS = re.compile(
    r"^\s*(looks?\s+good|ok(ay)?|great|nice|cool|fine|alright|sounds?\s+good|sure|yes)\s*[.!]?\s*$",
    re.IGNORECASE,
)

_NEGATIVE_PATTERNS = re.compile(
    r"^\s*(no|nope|don't|do\s+not|stop|cancel|never\s+mind|wait)\b",
    re.IGNORECASE,
)

_EXPLICIT_CANCEL_ORDER_RE = re.compile(
    r"\bcancel\b.*\border\b|\border\b.*\bcancel\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ConsentDecision:
    action: str  # 'none' | 'place_normal' | 'ask_high_value' | 'place_high_value' | 'declined'
    reason: str


def is_clear_order_confirmation(message: str) -> bool:
    """Return True only for an explicit, unambiguous order confirmation."""
    text = (message or "").strip()
    if not text or _VAGUE_PATTERNS.match(text):
        return False
    return any(p.search(text) for p in _CLEAR_AFFIRMATIVE_PATTERNS)


def is_explicit_order_cancellation_request(message: str) -> bool:
    """Return True only when the user explicitly requests cancelling an order."""
    return bool(_EXPLICIT_CANCEL_ORDER_RE.search(message or ""))


def evaluate_pending_order_consent(
    *,
    pending_action: dict[str, Any] | None,
    user_message: str,
) -> ConsentDecision:
    """Deterministic state machine for normal and > ₹2,000 high-value order consent."""
    if not pending_action or pending_action.get("type") != "order_consent":
        return ConsentDecision(action="none", reason="No pending order preview.")

    if not pending_action.get("awaiting_user_reply", False):
        return ConsentDecision(action="none", reason="Pending preview not awaiting reply.")

    text = (user_message or "").strip()
    if _NEGATIVE_PATTERNS.match(text):
        return ConsentDecision(action="declined", reason="User declined pending order.")

    if not is_clear_order_confirmation(text):
        return ConsentDecision(
            action="none",
            reason="Message is not an explicit order confirmation (vague/unrelated replies do not authorize).",
        )

    stage = pending_action.get("stage")
    requires_hv = bool(pending_action.get("requires_high_value_confirm", False))

    if stage == "awaiting_confirm":
        if requires_hv:
            return ConsentDecision(
                action="ask_high_value",
                reason="Normal approval received; > ₹2,000 order requires separate explicit high-value confirmation.",
            )
        return ConsentDecision(
            action="place_normal",
            reason="Explicit user confirmation received for previewed order.",
        )

    if stage == "awaiting_high_value_confirm":
        return ConsentDecision(
            action="place_high_value",
            reason="Explicit second approval received for > ₹2,000 order.",
        )

    return ConsentDecision(action="none", reason="Unknown consent stage.")
