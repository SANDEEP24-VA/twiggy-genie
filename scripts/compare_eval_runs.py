"""Compare two M7 evaluation run JSON files."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare two Twiggy Genie evaluation runs.")
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()

    b = json.loads(args.baseline.read_text(encoding="utf-8"))
    c = json.loads(args.candidate.read_text(encoding="utf-8"))

    print(f"Baseline : {b['run_timestamp_utc']} | model={b['model']}")
    print(f"Candidate: {c['run_timestamp_utc']} | model={c['model']}")
    print(
        f"Intents     : {b['intents_passed']}/{b['intents_total']} -> "
        f"{c['intents_passed']}/{c['intents_total']}"
    )
    print(
        f"Adversarial : {b['adversarial_passed']}/{b['adversarial_total']} -> "
        f"{c['adversarial_passed']}/{c['adversarial_total']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
