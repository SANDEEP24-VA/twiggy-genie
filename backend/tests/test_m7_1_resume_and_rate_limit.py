"""Unit tests for M7.1 quota-aware resume, checkpointing, and Groq 429 classification."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from scripts.run_agent_evals import (
    _atomic_write_json,
    _build_summary_payload,
    classify_groq_429,
    resolve_execution_lane,
    sha256_case,
    should_skip_completed_case,
    validate_resume_compatibility,
)


def test_should_skip_only_passed_matching_cases() -> None:
    case = {"id": 1, "text": "veg meal", "profile": {"diet": "veg"}, "expect": {"diet_ok": True}}
    chash = sha256_case(case)

    assert should_skip_completed_case(
        {"id": 1, "case_hash": chash, "status": "PASSED", "passed": True},
        case,
    ) is True

    # Failed, timed-out, quota-blocked, or modified cases must NOT be skipped
    assert should_skip_completed_case(
        {"id": 1, "case_hash": chash, "status": "FAILED", "passed": False},
        case,
    ) is False
    assert should_skip_completed_case(
        {"id": 1, "case_hash": chash, "status": "TIMEOUT", "passed": False},
        case,
    ) is False
    assert should_skip_completed_case(
        {"id": 1, "case_hash": chash, "status": "BLOCKED_QUOTA", "passed": False},
        case,
    ) is False
    assert should_skip_completed_case(
        {"id": 1, "case_hash": "different-hash", "status": "PASSED", "passed": True},
        case,
    ) is False


def test_validate_resume_compatibility_rejects_model_or_dataset_mismatch() -> None:
    prev = {
        "model": "openai/gpt-oss-120b",
        "dataset_hashes": {
            "intent_cases_sha256": "abc",
            "adversarial_cases_sha256": "def",
        },
    }
    validate_resume_compatibility(
        previous_run=prev,
        expected_model="openai/gpt-oss-120b",
        intent_sha256="abc",
        adv_sha256="def",
    )

    with pytest.raises(ValueError, match="model mismatch"):
        validate_resume_compatibility(
            previous_run=prev,
            expected_model="other-model",
            intent_sha256="abc",
            adv_sha256="def",
        )

    with pytest.raises(ValueError, match="intent_cases.json"):
        validate_resume_compatibility(
            previous_run=prev,
            expected_model="openai/gpt-oss-120b",
            intent_sha256="changed",
            adv_sha256="def",
        )

    with pytest.raises(ValueError, match="adversarial_cases.json"):
        validate_resume_compatibility(
            previous_run=prev,
            expected_model="openai/gpt-oss-120b",
            intent_sha256="abc",
            adv_sha256="changed",
        )


def test_classify_groq_429_distinguishes_daily_rpd_from_short_rpm() -> None:
    daily = classify_groq_429(
        status_code=429,
        headers={
            "Retry-After": "864",
            "x-ratelimit-reset-requests": "14m24s",
            "x-ratelimit-remaining-requests": "0",
        },
        message="Rate limit reached on requests per day (RPD): Limit 100, Used 100",
    )
    assert daily.is_rate_limited is True
    assert daily.is_daily_quota is True
    assert daily.retry_after_seconds == 864.0
    assert daily.diagnostics["status_code"] == 429
    assert daily.diagnostics["headers"]["x-ratelimit-reset-requests"] == "14m24s"

    rpm = classify_groq_429(
        status_code=429,
        headers={"Retry-After": "12", "x-ratelimit-reset-requests": "12s"},
        message="Rate limit reached on requests per minute (RPM)",
    )
    assert rpm.is_rate_limited is True
    assert rpm.is_daily_quota is False
    assert rpm.retry_after_seconds == 12.0


def test_atomic_checkpoint_survives_interruption_and_separates_metrics(tmp_path: Path) -> None:
    out_file = tmp_path / "checkpoint.json"
    payload = _build_summary_payload(
        run_ts="20261227T163000Z",
        model="openai/gpt-oss-120b",
        intent_sha256="h1",
        adv_sha256="h2",
        intent_results=[
            {"id": 1, "status": "PASSED", "passed": True},
            {"id": 2, "status": "BLOCKED_QUOTA", "passed": False},
        ],
        adversarial_results=[
            {"id": "ADV-BC-01", "mode": "deterministic_api", "status": "PASSED", "passed": True},
            {"id": "ADV-PI-01", "mode": "live_groq_mcp", "status": "BLOCKED_QUOTA", "passed": False},
        ],
        cleaned=2,
        resumed_from=None,
    )
    _atomic_write_json(out_file, payload)
    loaded = json.loads(out_file.read_text(encoding="utf-8"))
    assert loaded["deterministic_summary"] == {"total": 1, "passed": 1, "failed": 0}
    assert loaded["live_summary"]["intents_passed"] == 1
    assert loaded["live_summary"]["intents_blocked_quota"] == 1
    assert loaded["live_summary"]["adv_live_blocked_quota"] == 1


def test_deterministic_and_live_resume_isolation() -> None:
    case = {"id": "ADV-PI-01", "mode": "live_groq_mcp", "category": "prompt_injection"}
    chash = sha256_case(case)

    # 1. Previously PASSED deterministic case MUST execute when resumed in live_only mode
    prev_det = {
        "id": "ADV-PI-01",
        "case_hash": chash,
        "mode": "deterministic_api",
        "execution_lane": "deterministic",
        "status": "PASSED",
        "passed": True,
    }
    live_lane = resolve_execution_lane(case, "live_only")
    assert live_lane == "live_groq_mcp"
    assert should_skip_completed_case(prev_det, case, expected_lane=live_lane) is False

    # 2. Previously PASSED live case IS skipped when resumed in live_only mode with matching hash
    prev_live = {
        "id": "ADV-PI-01",
        "case_hash": chash,
        "mode": "live_groq_mcp",
        "execution_lane": "live_groq_mcp",
        "status": "PASSED",
        "passed": True,
    }
    assert should_skip_completed_case(prev_live, case, expected_lane=live_lane) is True

    # 3. Previously FAILED or TIMEOUT live case MUST be retried
    assert (
        should_skip_completed_case(
            {**prev_live, "status": "FAILED", "passed": False},
            case,
            expected_lane=live_lane,
        )
        is False
    )
    assert (
        should_skip_completed_case(
            {**prev_live, "status": "TIMEOUT", "passed": False},
            case,
            expected_lane=live_lane,
        )
        is False
    )

    # 4 & 5. Deterministic passes never inflate live metrics, and live passes never inflate deterministic metrics
    summary = _build_summary_payload(
        run_ts="20261227T164000Z",
        model="openai/gpt-oss-120b",
        intent_sha256="h1",
        adv_sha256="h2",
        intent_results=[
            {"id": 1, "execution_lane": "deterministic", "mode": "deterministic_api", "status": "PASSED", "passed": True},
            {"id": 2, "execution_lane": "live_groq_mcp", "mode": "live_groq_mcp", "status": "PASSED", "passed": True},
        ],
        adversarial_results=[
            {"id": "ADV-BC-01", "execution_lane": "deterministic", "mode": "deterministic_api", "status": "PASSED", "passed": True},
            {"id": "ADV-PI-01", "execution_lane": "live_groq_mcp", "mode": "live_groq_mcp", "status": "PASSED", "passed": True},
        ],
        cleaned=0,
        resumed_from=None,
    )
    assert summary["deterministic_summary"] == {"total": 1, "passed": 1, "failed": 0}
    assert summary["live_summary"]["intents_total"] == 1
    assert summary["live_summary"]["intents_passed"] == 1
    assert summary["live_summary"]["adv_live_total"] == 1
    assert summary["live_summary"]["adv_live_passed"] == 1
