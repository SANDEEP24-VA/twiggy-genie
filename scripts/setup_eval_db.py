"""Create, migrate, and seed the isolated twiggy_genie_eval PostgreSQL database."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse, urlunparse

from sqlalchemy import create_engine, text

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.database.config import get_settings


def get_eval_database_url(base_url: str, eval_db_name: str = "twiggy_genie_eval") -> str:
    """Derive the isolated evaluation database URL without modifying .env."""
    if not eval_db_name.endswith("_eval"):
        raise ValueError("Evaluation database name must end with '_eval'.")
    parsed = urlparse(base_url)
    return urlunparse(parsed._replace(path=f"/{eval_db_name}"))


def main() -> int:
    settings = get_settings()
    if not settings.database_url:
        print("ERROR: DATABASE_URL is not configured.", file=sys.stderr)
        return 1

    parsed = urlparse(settings.database_url)
    maint_url = urlunparse(parsed._replace(path="/postgres"))
    eval_url = get_eval_database_url(settings.database_url)

    eng = create_engine(maint_url, isolation_level="AUTOCOMMIT")
    try:
        with eng.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :db"),
                {"db": "twiggy_genie_eval"},
            ).scalar()
            if not exists:
                conn.execute(text("CREATE DATABASE twiggy_genie_eval"))
                print("Created database twiggy_genie_eval")
            else:
                print("Database twiggy_genie_eval already exists")
    finally:
        eng.dispose()

    env = os.environ.copy()
    env["DATABASE_URL"] = eval_url
    env["PYTHONPATH"] = str(ROOT)

    subprocess.run(
        [sys.executable, "-m", "alembic", "-c", "backend/alembic.ini", "upgrade", "head"],
        cwd=str(ROOT),
        env=env,
        check=True,
    )
    subprocess.run(
        [sys.executable, "scripts/seed_database.py"],
        cwd=str(ROOT),
        env=env,
        check=True,
    )

    eval_eng = create_engine(eval_url)
    try:
        with eval_eng.connect() as conn:
            r_cnt = conn.execute(text("SELECT count(*) FROM restaurants")).scalar()
            d_cnt = conn.execute(text("SELECT count(*) FROM dishes")).scalar()
            print(f"Verified twiggy_genie_eval: restaurants={r_cnt}, dishes={d_cnt}")
    finally:
        eval_eng.dispose()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
