"""Data quality checks for a pipeline run (stored in pipeline_runs.quality)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

Status = Literal["pass", "warn", "fail"]

MAX_MISSING_COMPANY_OR_URL_PCT = 10.0
WARN_EXTRACTION_FAILED_PCT = 20.0


@dataclass
class QualityInputs:
    jobs_touched: int
    jobs_missing_company_or_url: int
    extraction_attempted: int
    extraction_failed: int
    fetched_by_source: dict[str, int]
    previous_fetched_by_source: dict[str, int]
    stale_new: int
    source_warnings: list[str] = field(default_factory=list)


def _pct(part: int, whole: int) -> float:
    return round(100.0 * part / whole, 2) if whole else 0.0


def _check(name: str, status: Status, value: Any, message: str, **extra: Any) -> dict[str, Any]:
    return {"name": name, "status": status, "value": value, "message": message, **extra}


def run_checks(q: QualityInputs) -> dict[str, Any]:
    checks: list[dict[str, Any]] = []

    missing = _pct(q.jobs_missing_company_or_url, q.jobs_touched)
    checks.append(
        _check(
            "missing_company_or_url",
            "fail" if missing > MAX_MISSING_COMPANY_OR_URL_PCT else "pass",
            missing,
            f"{q.jobs_missing_company_or_url}/{q.jobs_touched} jobs touched this run "
            "lack company or url",
            threshold=MAX_MISSING_COMPANY_OR_URL_PCT,
        )
    )

    failed = _pct(q.extraction_failed, q.extraction_attempted)
    checks.append(
        _check(
            "extraction_failed",
            "warn" if failed > WARN_EXTRACTION_FAILED_PCT else "pass",
            failed,
            f"{q.extraction_failed}/{q.extraction_attempted} extractions failed",
            threshold=WARN_EXTRACTION_FAILED_PCT,
        )
    )

    silent = sorted(
        name
        for name, n in q.fetched_by_source.items()
        if n == 0 and q.previous_fetched_by_source.get(name, 0) > 0
    )
    checks.append(
        _check(
            "silent_sources",
            "warn" if silent else "pass",
            silent,
            "sources returning 0 items that returned items last run" if silent else "ok",
        )
    )

    checks.append(
        _check(
            "expired_still_new",
            "fail" if q.stale_new else "pass",
            q.stale_new,
            f"{q.stale_new} jobs past their deadline are still triage='new'",
        )
    )

    if q.source_warnings:
        checks.append(
            _check("source_warnings", "warn", q.source_warnings, "; ".join(q.source_warnings))
        )

    statuses = {c["status"] for c in checks}
    overall: Status = "fail" if "fail" in statuses else "warn" if "warn" in statuses else "pass"
    return {"status": overall, "checks": checks}
