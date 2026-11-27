"""Pipeline entrypoint: python -m magang_radar.main [--dry-run] [--source X] [--no-llm]."""

from __future__ import annotations

import argparse
import logging
from collections.abc import Sequence

SOURCES = ("gmail", "greenhouse", "lever")

log = logging.getLogger("magang_radar")


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="magang_radar", description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="do not write to DB or send push")
    parser.add_argument("--source", choices=SOURCES, help="run only one source")
    parser.add_argument("--no-llm", action="store_true", help="skip LLM calls, use fixtures")
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    log.info(
        "pipeline start dry_run=%s source=%s no_llm=%s", args.dry_run, args.source, args.no_llm
    )
    log.info("pipeline stages not implemented yet (phase 0 skeleton)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
