"""Validate official Twiggy Genie datasets and generate JSON/Markdown reports."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.database.config import get_settings
from backend.app.services.dataset_validator import (
    render_markdown_report,
    validate_all_datasets,
)


def main() -> int:
    settings = get_settings()
    data_dir = Path(settings.data_dir)
    if not data_dir.is_absolute():
        data_dir = ROOT / data_dir

    report = validate_all_datasets(data_dir)
    reports_dir = ROOT / "data" / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)

    json_path = reports_dir / "dataset_validation.json"
    md_path = reports_dir / "dataset_validation.md"

    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")

    print(f"Validation status: {report['overall_status']}")
    print(f"Reports written to: {json_path} and {md_path}")
    return 0 if report["overall_status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
