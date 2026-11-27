"""Pipeline entrypoint: python -m magang_radar.main [--dry-run] [--source X] [--no-llm]."""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from collections.abc import Sequence
from pathlib import Path

import yaml

from .db import MemoryStore, PgStore, Store, connect
from .extract import Extractor, HeuristicExtractor, LLMExtractor
from .sources.base import Source, TitleFilter
from .sources.greenhouse import GreenhouseSource
from .sources.lever import LeverSource

SOURCES = ("gmail", "greenhouse", "lever")
ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = ROOT / "config"

log = logging.getLogger("magang_radar")


def load_dotenv(path: Path) -> None:
    """Minimal .env loader for local runs; real env vars (e.g. GitHub Secrets) win."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip('"').strip("'")
        if value:
            os.environ.setdefault(key.strip(), value)


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="magang_radar", description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="do not write to DB or send push")
    parser.add_argument("--source", choices=SOURCES, help="run only one source")
    parser.add_argument(
        "--no-llm", action="store_true", help="skip LLM calls (heuristic extractor)"
    )
    return parser.parse_args(argv)


def build_sources(selected: str | None, excluded_keywords: list[str]) -> list[Source]:
    cfg = yaml.safe_load((CONFIG_DIR / "companies.yaml").read_text()) or {}
    title_filter = TitleFilter(cfg.get("title_include") or [], excluded_keywords)
    sources: list[Source] = []
    if selected in (None, "greenhouse") and cfg.get("greenhouse"):
        sources.append(GreenhouseSource(cfg["greenhouse"], title_filter))
    if selected in (None, "lever") and cfg.get("lever"):
        sources.append(LeverSource(cfg["lever"], title_filter))
    if selected in (None, "gmail"):
        log.info("gmail source not implemented yet (phase 3), skipping")
    return sources


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
        stream=sys.stdout,
    )
    for noisy in ("httpx", "httpx2", "httpcore", "anthropic"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    load_dotenv(ROOT / ".env")
    log.info(
        "pipeline start dry_run=%s source=%s no_llm=%s", args.dry_run, args.source, args.no_llm
    )

    db_url = os.environ.get("DATABASE_URL")
    conn = None
    store: Store
    if args.dry_run:
        # Dry run: read the real profile if a DB is configured, but write only to memory.
        store = MemoryStore()
        if db_url:
            with connect(db_url) as ro:
                store.profile = PgStore(ro).get_profile()
    else:
        if not db_url:
            log.error("DATABASE_URL is not set (use --dry-run to run without a database)")
            return 2
        conn = connect(db_url)
        store = PgStore(conn)

    extractor: Extractor
    llm_usage = None
    if args.no_llm:
        extractor = HeuristicExtractor()
    else:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            log.error("ANTHROPIC_API_KEY is not set (use --no-llm to skip extraction)")
            return 2
        llm = LLMExtractor.from_env(max_calls=int(os.environ.get("MAX_LLM_CALLS") or 150))
        extractor, llm_usage = llm, llm.usage

    from .pipeline import run_pipeline

    try:
        result = run_pipeline(
            store,
            build_sources(args.source, store.get_profile().excluded_keywords),
            extractor,
            push_min_score=float(os.environ.get("PUSH_MIN_SCORE") or 60),
            llm_usage=llm_usage,
        )
    finally:
        if conn is not None:
            conn.close()

    if args.dry_run and isinstance(store, MemoryStore):
        top = sorted(store.jobs.values(), key=lambda j: j["score"], reverse=True)[:10]
        log.info("dry-run top %d jobs:", len(top))
        for j in top:
            log.info("  %5.1f  %s @ %s  [%s]", j["score"], j["title"], j["company"], j["location"])
    log.info("quality: %s", json.dumps(result.quality.get("status")))
    return 1 if result.status == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
