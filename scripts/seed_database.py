"""Validate datasets and seed PostgreSQL idempotently (M1)."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.database.config import get_settings
from backend.app.database.session import Base, build_engine, get_session_factory
from backend.app.models import Dish, DishAllergen, Restaurant  # noqa: F401
from backend.app.services.dataset_seeder import seed_catalog
from backend.app.services.dataset_validator import validate_all_datasets


def main() -> int:
    settings = get_settings()
    data_dir = Path(settings.data_dir)
    if not data_dir.is_absolute():
        data_dir = ROOT / data_dir

    report = validate_all_datasets(data_dir)
    if report["overall_status"] != "PASS":
        print("Dataset validation failed; aborting seed:", report["validation_errors"])
        return 1

    engine = build_engine()
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(engine)
    with session_factory() as db:
        counts = seed_catalog(db, data_dir)
    print(f"Seed complete: {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
