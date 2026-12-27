"""Render Free-tier startup script: migrate, idempotently seed, then start Uvicorn."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run_startup_tasks() -> None:
    """Run Alembic migrations and idempotent catalog seeding before starting Uvicorn."""
    env = os.environ.copy()
    env.setdefault("PYTHONPATH", str(ROOT))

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


def main() -> int:
    run_startup_tasks()
    port = os.environ.get("PORT", "10000")
    cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "backend.app.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        str(port),
    ]
    os.execv(sys.executable, cmd)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
