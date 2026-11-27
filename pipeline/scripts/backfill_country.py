"""Recompute jobs.country from jobs.location for every job (idempotent).

    uv run python scripts/backfill_country.py

Run after improving normalize.country_from_location.
"""

from __future__ import annotations

import os
from collections import Counter

from magang_radar.db import connect
from magang_radar.main import ROOT, load_dotenv
from magang_radar.normalize import country_from_location


def main() -> None:
    load_dotenv(ROOT / ".env")
    with connect(os.environ["DATABASE_URL"]) as conn, conn.transaction():
        rows = conn.execute("select id, location from jobs").fetchall()
        updates = [(country_from_location(r["location"]), r["id"]) for r in rows]
        with conn.cursor() as cur:
            cur.executemany("update jobs set country = %s where id = %s", updates)
    counts = Counter(c or "(unknown)" for c, _ in updates)
    print(f"updated {len(updates)} jobs:", dict(counts.most_common()))


if __name__ == "__main__":
    main()
