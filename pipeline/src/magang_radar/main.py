"""Pipeline entrypoint.

python -m magang_radar.main [--dry-run] [--source gmail|greenhouse|lever] [--no-llm]
                            [--gmail-since YYYY-MM-DD]
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from collections.abc import Sequence
from datetime import date
from pathlib import Path

import yaml

from .db import MemoryStore, PgStore, Store, connect
from .extract import Extractor, HeuristicExtractor, LLMExtractor
from .notify import Notifier
from .sources.base import Source, TitleFilter
from .sources.gmail_imap import GmailSource, Splitter, load_rules, since_date
from .sources.greenhouse import GreenhouseSource
from .sources.instagram import GraphClient, InstagramSource
from .sources.lever import LeverSource

SOURCES = ("gmail", "greenhouse", "lever", "instagram")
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
    parser = argparse.ArgumentParser(prog="magang_radar", description="MagangRadar pipeline")
    parser.add_argument("--dry-run", action="store_true", help="do not write to DB or send push")
    parser.add_argument("--source", choices=SOURCES, help="run only one source")
    parser.add_argument("--no-llm", action="store_true", help="heuristic extractor, no LLM")
    parser.add_argument(
        "--gmail-since",
        type=date.fromisoformat,
        help="read alert emails since YYYY-MM-DD (default: last successful run, else 3 days)",
    )
    return parser.parse_args(argv)


def build_sources(
    selected: str | None,
    excluded_keywords: list[str],
    *,
    gmail_since: date | None = None,
    splitter: Splitter | None = None,
    store: Store | None = None,
    keywords: list[str] | None = None,
) -> list[Source]:
    cfg = yaml.safe_load((CONFIG_DIR / "companies.yaml").read_text()) or {}
    title_filter = TitleFilter(cfg.get("title_include") or [], excluded_keywords)
    sources: list[Source] = []
    if selected in (None, "gmail"):
        address, password = os.environ.get("GMAIL_ADDRESS"), os.environ.get("GMAIL_APP_PASSWORD")
        if address and password:
            rules = load_rules(yaml.safe_load((CONFIG_DIR / "email_senders.yaml").read_text()))
            sources.append(
                GmailSource(
                    address,
                    password,
                    os.environ.get("GMAIL_LABEL") or "job-alerts",
                    rules,
                    # Alerts are already personalised: only drop excluded keywords.
                    TitleFilter([], excluded_keywords),
                    since=gmail_since or since_date(None),
                    splitter=splitter,
                )
            )
        else:
            log.warning("GMAIL_ADDRESS/GMAIL_APP_PASSWORD not set, skipping gmail source")
    if selected in (None, "greenhouse") and cfg.get("greenhouse"):
        sources.append(GreenhouseSource(cfg["greenhouse"], title_filter))
    if selected in (None, "lever") and cfg.get("lever"):
        sources.append(LeverSource(cfg["lever"], title_filter))
    if selected in (None, "instagram") and store is not None:
        ig = instagram_source(store, keywords or [], excluded_keywords)
        if ig is not None:
            sources.append(ig)
    return sources


def instagram_source(
    store: Store, keywords: list[str], excluded_keywords: list[str]
) -> InstagramSource | None:
    """Instagram via the Graph API, unless disabled or not configured."""
    if (os.environ.get("INSTAGRAM_ENABLED") or "true").strip().lower() in ("0", "false", "no"):
        log.info("instagram source disabled (INSTAGRAM_ENABLED=false)")
        return None
    user_id, token = os.environ.get("IG_USER_ID"), os.environ.get("IG_ACCESS_TOKEN")
    if not user_id or not token:
        log.warning("IG_USER_ID/IG_ACCESS_TOKEN not set, skipping instagram source")
        return None
    client = GraphClient(user_id, token, os.environ.get("GRAPH_API_VERSION") or "v27.0")
    return InstagramSource(
        store,
        client,
        keywords,
        excluded_keywords,
        app_id=os.environ.get("META_APP_ID"),
        app_secret=os.environ.get("META_APP_SECRET"),
    )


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
    pg: PgStore | None = None
    store: Store
    if args.dry_run:
        # Dry run: read the real profile if a DB is configured, but write only to memory.
        store = MemoryStore()
        if db_url:
            with connect(db_url) as ro:
                store.profile = PgStore(ro).get_profile()
                store.ig_accounts = PgStore(ro).instagram_accounts()
    else:
        if not db_url:
            log.error("DATABASE_URL is not set (use --dry-run to run without a database)")
            return 2
        pg = PgStore(connect(db_url), url=db_url)
        store = pg

    extractor: Extractor
    llm_usage = None
    splitter: Splitter | None = None
    if args.no_llm:
        extractor = HeuristicExtractor()
    else:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            log.error("ANTHROPIC_API_KEY is not set (use --no-llm to skip extraction)")
            return 2
        llm = LLMExtractor.from_env(max_calls=int(os.environ.get("MAX_LLM_CALLS") or 150))
        extractor, llm_usage, splitter = llm, llm.usage, llm.split_email

    notifier = None
    if not args.dry_run and os.environ.get("VAPID_PRIVATE_KEY") and os.environ.get("VAPID_SUBJECT"):
        notifier = Notifier(os.environ["VAPID_PRIVATE_KEY"], os.environ["VAPID_SUBJECT"])
    elif not args.dry_run:
        log.warning("VAPID_PRIVATE_KEY/VAPID_SUBJECT not set, push notifications disabled")

    from .pipeline import run_pipeline

    try:
        gmail_since = args.gmail_since or since_date(store.last_success_started_at())
        result = run_pipeline(
            store,
            build_sources(
                args.source,
                store.get_profile().excluded_keywords,
                gmail_since=gmail_since,
                splitter=splitter,
                store=store,
                keywords=store.get_profile().keywords,
            ),
            extractor,
            push_min_score=float(os.environ.get("PUSH_MIN_SCORE") or 60),
            llm_usage=llm_usage,
            notifier=notifier,
        )
    finally:
        if pg is not None:
            pg.close()

    if args.dry_run and isinstance(store, MemoryStore):
        top = sorted(store.jobs.values(), key=lambda j: j["score"], reverse=True)[:10]
        log.info("dry-run top %d jobs:", len(top))
        for j in top:
            log.info("  %5.1f  %s @ %s  [%s]", j["score"], j["title"], j["company"], j["location"])
    log.info("quality: %s", json.dumps(result.quality.get("status")))
    return 1 if result.status == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
