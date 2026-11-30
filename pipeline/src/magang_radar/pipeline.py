"""Pipeline orchestration: ingest -> extract -> normalize -> dedup -> score -> quality.

One call to ``run_pipeline`` = one pipeline_runs row. A failing source never aborts
the run (status becomes 'partial'); only an unexpected top-level error marks it 'failed'.
"""

from __future__ import annotations

import logging
import traceback
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from pydantic import ValidationError

from .db import NewJob, PendingItem, Store
from .dedup import WINDOW_DAYS, find_duplicate, make_dedup_key
from .extract import BudgetExhausted, ExtractedJob, ExtractionError, Extractor
from .models import Profile, RawItem, ScoreInput
from .normalize import country_from_location, normalize_company, normalize_skills
from .notify import Notifier, TopJob, build_message
from .quality import QualityInputs, run_checks
from .score import WIB, score_job
from .sources.base import Source

log = logging.getLogger(__name__)

PENDING_BATCH = 1000


@dataclass
class SourceStats:
    fetched: int = 0
    kept: int = 0
    raw_new: int = 0
    extracted: int = 0
    cached: int = 0
    failed: int = 0
    jobs_new: int = 0
    jobs_merged: int = 0
    merged_before_llm: int = 0
    skipped: int = 0
    no_jobs: int = 0
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    token: dict[str, Any] | None = None


@dataclass
class RunResult:
    run_id: int
    status: str
    stats: dict[str, Any]
    quality: dict[str, Any]
    new_jobs: list[TopJob]


def finalize(item: RawItem, ex: ExtractedJob) -> ExtractedJob:
    """Merge LLM output with authoritative source hints (API metadata beats extraction)."""
    return ex.model_copy(
        update={
            "title": (ex.title or item.title_hint or "").strip() or "(tanpa judul)",
            "company": item.company_hint or ex.company,
            "location": ex.location or item.location_hint,
            "is_remote": ex.is_remote if ex.is_remote is not None else item.remote_hint,
            "deadline": ex.deadline or item.deadline_hint,
            "url": item.url or ex.url,
            "skills": normalize_skills(ex.skills),
        }
    )


def _process_item(
    store: Store,
    pending: PendingItem,
    extractor: Extractor,
    profile: Profile,
    now: datetime,
    st: SourceStats,
    new_jobs: list[TopJob],
) -> None:
    item = RawItem.model_validate(pending.payload["item"])
    since = now - timedelta(days=WINDOW_DAYS)

    # Cheap path: API sources already give title + company, so a posting that matches an
    # existing job (e.g. the same role listed per city) is merged without an LLM call.
    if item.title_hint and item.company_hint and "_extraction" not in pending.payload:
        with store.transaction():
            company_norm = normalize_company(item.company_hint)
            match = find_duplicate(
                item.company_hint, item.title_hint, store.candidates(company_norm, since)
            )
            if match:
                store.touch_job(match.job_id, now)
                store.add_job_source(match.job_id, pending.raw_item_id, pending.source_id, item.url)
                store.mark_processed(pending.raw_item_id, None)
                st.jobs_merged += 1
                st.merged_before_llm += 1
                return

    today = now.astimezone(WIB).date()
    cached = pending.payload.get("_extraction")

    # Instagram: one post can hold several positions -> several jobs, all traced to the post.
    if item.source_kind == "instagram":
        if cached and "jobs" in cached:
            jobs = [ExtractedJob.model_validate(j) for j in cached["jobs"]]
            st.cached += 1
        else:
            jobs = extractor.extract_many(item, today)
            st.extracted += 1
        link = item.payload.get("permalink") or item.url
        with store.transaction():
            for ex in jobs:
                _upsert_job(
                    store,
                    finalize(item, ex),
                    item,
                    pending,
                    link,
                    profile,
                    now,
                    since,
                    st,
                    new_jobs,
                )
            store.mark_processed(
                pending.raw_item_id, {"jobs": [j.model_dump(mode="json") for j in jobs]}
            )
        if not jobs:
            st.no_jobs += 1
        return

    if cached:
        ex = ExtractedJob.model_validate(cached)
        st.cached += 1
    else:
        ex = extractor.extract(item, today)
        st.extracted += 1
    with store.transaction():
        _upsert_job(
            store, finalize(item, ex), item, pending, item.url, profile, now, since, st, new_jobs
        )
        store.mark_processed(pending.raw_item_id, ex.model_dump(mode="json"))


def _upsert_job(
    store: Store,
    job: ExtractedJob,
    item: RawItem,
    pending: PendingItem,
    link: str | None,
    profile: Profile,
    now: datetime,
    since: datetime,
    st: SourceStats,
    new_jobs: list[TopJob],
) -> str:
    """Merge into an existing job (same company, similar title, 30 days) or insert a scored one.

    Either way, record lineage: which raw item (and link) this job was seen in.
    """
    company_norm = normalize_company(job.company)
    match = find_duplicate(job.company, job.title, store.candidates(company_norm, since))
    if match:
        store.touch_job(match.job_id, now)
        job_id = match.job_id
        st.jobs_merged += 1
    else:
        score, breakdown = score_job(
            ScoreInput(
                title=job.title,
                location=job.location,
                is_remote=job.is_remote,
                work_type=job.work_type,
                is_paid=job.is_paid,
                deadline=job.deadline,
                skills=job.skills,
                posted_at=item.posted_at,
                first_seen_at=now,
            ),
            profile,
            now,
        )
        job_id = store.insert_job(
            NewJob(
                title=job.title,
                company=job.company,
                company_norm=company_norm,
                location=job.location,
                country=country_from_location(job.location),
                is_remote=job.is_remote,
                work_type=job.work_type,
                is_paid=job.is_paid,
                duration_months=job.duration_months,
                deadline=job.deadline,
                summary=job.summary_id,
                skills=job.skills,
                url=job.url,
                posted_at=item.posted_at,
                seen_at=now,
                dedup_key=make_dedup_key(job.company, job.title),
                score=score,
                score_breakdown=breakdown,
            )
        )
        st.jobs_new += 1
        new_jobs.append(TopJob(job.title, job.company, score))
    store.add_job_source(job_id, pending.raw_item_id, pending.source_id, link)
    return job_id


def run_pipeline(
    store: Store,
    sources: list[Source],
    extractor: Extractor,
    *,
    now: datetime | None = None,
    push_min_score: float = 60,
    llm_usage: Any = None,
    notifier: Notifier | None = None,
) -> RunResult:
    run_id, started_at = store.start_run()
    now = now or started_at
    per_source: dict[str, SourceStats] = {}
    new_jobs: list[TopJob] = []
    status = "success"
    error: str | None = None
    quality: dict[str, Any] = {}
    extra: dict[str, Any] = {}

    try:
        profile = store.get_profile()
        source_rows = store.source_ids()

        # 1. Ingest: each source isolated.
        active: list[str] = []
        for src in sources:
            st = per_source.setdefault(src.name, SourceStats())
            row = source_rows.get(src.name)
            if row is None or not row[1]:
                log.info("source %s missing or disabled in DB, skipping", src.name)
                continue
            active.append(src.name)
            try:
                res = src.fetch()
            except Exception as exc:
                log.exception("source %s failed", src.name)
                st.errors.append(f"fetch: {exc}")
                status = "partial"
                continue
            st.fetched, st.kept = res.fetched, len(res.items)
            st.errors.extend(res.errors)
            st.skipped = getattr(res, "skipped", 0)
            st.warnings.extend(getattr(res, "warnings", None) or [])
            st.token = getattr(res, "token", None)
            if res.errors:
                status = "partial"
            st.raw_new = store.insert_raw_items(row[0], res.items)
            log.info(
                "ingest %s: fetched=%d kept=%d new_raw=%d",
                src.name,
                st.fetched,
                st.kept,
                st.raw_new,
            )

        # 2-5. Extract, normalize, dedup, score: each item isolated.
        deferred = 0
        for pending in store.pending_items(active, PENDING_BATCH):
            st = per_source[pending.source_name]
            try:
                _process_item(store, pending, extractor, profile, now, st, new_jobs)
            except BudgetExhausted:
                deferred += 1
                continue
            except (ExtractionError, ValidationError) as exc:
                st.failed += 1
                store.mark_failed(pending.raw_item_id, str(exc))
                log.warning("item %d failed: %s", pending.raw_item_id, exc)
        if deferred:
            log.warning("LLM budget exhausted: %d items deferred to the next run", deferred)

        # Housekeeping: expire past-deadline jobs, refresh time-dependent scores.
        today = now.astimezone(WIB).date()
        expired = store.expire_jobs(today)
        rescored = [(jid, *score_job(si, profile, now)) for jid, si in store.jobs_for_rescore()]
        store.update_scores(rescored)

        # Quality.
        counts = store.quality_counts(started_at)
        attempted = sum(s.extracted + s.failed for s in per_source.values())
        failed = sum(s.failed for s in per_source.values())
        quality = run_checks(
            QualityInputs(
                jobs_touched=counts.jobs_touched,
                jobs_missing_company_or_url=counts.jobs_missing_company_or_url,
                extraction_attempted=attempted,
                extraction_failed=failed,
                fetched_by_source={n: per_source[n].fetched for n in active},
                previous_fetched_by_source=store.previous_fetch_counts(),
                stale_new=counts.stale_new,
                source_warnings=[w for s in per_source.values() for w in s.warnings],
            )
        )
        if quality["status"] == "fail":
            status = "partial"

        # Notify: one push summarising today's matches (never for an empty day).
        matches = sorted(
            (j for j in new_jobs if j.score >= push_min_score), key=lambda j: j.score, reverse=True
        )
        message = build_message(len(matches), matches[0]) if matches else None
        push: dict[str, Any] = {"matches": len(matches), "message": message, "sent": 0}
        if message and notifier is not None:
            try:
                push.update(
                    notifier.send_all(store, {"title": "MagangRadar", "body": message, "url": "/"})
                )
            except Exception as exc:  # a push outage must not fail the run
                log.exception("push notification failed")
                push["error"] = str(exc)
        extra = {
            "deferred_by_budget": deferred,
            "expired": expired,
            "rescored": len(rescored),
            "push": push,
        }
    except Exception as exc:
        status = "failed"
        error = "".join(traceback.format_exception_only(exc)).strip()
        log.exception("pipeline failed")

    stats = {
        "sources": {n: s.__dict__ for n, s in per_source.items()},
        "totals": {
            k: sum(getattr(s, k) for s in per_source.values())
            for k in (
                "merged_before_llm",
                "fetched",
                "kept",
                "raw_new",
                "extracted",
                "cached",
                "failed",
                "jobs_new",
                "jobs_merged",
            )
        },
        "llm": llm_usage.as_dict() if llm_usage is not None else None,
        **extra,
    }
    store.finish_run(run_id, status, stats, quality, error)
    log.info("run %s finished: status=%s totals=%s", run_id, status, stats["totals"])
    return RunResult(run_id, status, stats, quality, new_jobs)
