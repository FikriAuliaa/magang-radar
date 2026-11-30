"""Persistence layer.

``Store`` is the interface the pipeline talks to. ``PgStore`` uses plain SQL via
psycopg 3 against the Drizzle-managed schema (web/src/db/schema.ts). ``MemoryStore``
implements the same interface in memory for ``--dry-run`` and tests.
"""

from __future__ import annotations

import contextlib
import itertools
import logging
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager, nullcontext
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Protocol
from zoneinfo import ZoneInfo

import psycopg
from psycopg.pq import TransactionStatus
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .dedup import Candidate
from .models import Profile, RawItem, ScoreInput
from .score import DEFAULT_WEIGHTS

log = logging.getLogger(__name__)

DEFAULT_PROFILE = Profile(
    skills=["Python", "SQL", "PostgreSQL", "ETL", "Data Engineering", "Machine Learning", "LLM"],
    keywords=["data", "data engineer", "etl", "automation", "ai", "machine learning", "ml", "llm"],
    excluded_keywords=["senior", "lead", "principal", "staff", "manager", "director", "head of"],
    locations=["Surabaya", "Remote"],
    weights=DEFAULT_WEIGHTS,
)


@dataclass
class PendingItem:
    raw_item_id: int
    source_id: int
    source_name: str
    payload: dict[str, Any]


@dataclass
class NewJob:
    title: str
    company: str | None
    company_norm: str
    location: str | None
    country: str | None
    is_remote: bool | None
    work_type: str
    is_paid: bool | None
    duration_months: int | None
    deadline: date | None
    summary: str | None
    skills: list[str]
    url: str | None
    posted_at: datetime | None
    seen_at: datetime
    dedup_key: str
    score: float
    score_breakdown: dict[str, Any]


@dataclass
class QualityCounts:
    jobs_touched: int
    jobs_missing_company_or_url: int
    stale_new: int


class Store(Protocol):
    def transaction(self) -> Any: ...
    def get_profile(self) -> Profile: ...
    def source_ids(self) -> dict[str, tuple[int, bool]]: ...
    def last_success_started_at(self) -> datetime | None: ...
    def previous_fetch_counts(self) -> dict[str, int]: ...
    def start_run(self) -> tuple[int, datetime]: ...
    def finish_run(
        self, run_id: int, status: str, stats: dict, quality: dict, error: str | None
    ) -> None: ...
    def insert_raw_items(self, source_id: int, items: list[RawItem]) -> int: ...
    def pending_items(self, source_names: list[str], limit: int) -> list[PendingItem]: ...
    def mark_processed(self, raw_item_id: int, extraction: dict[str, Any] | None) -> None: ...
    def mark_failed(self, raw_item_id: int, error: str) -> None: ...
    def candidates(self, company_norm: str, since: datetime) -> list[Candidate]: ...
    def insert_job(self, job: NewJob) -> str: ...
    def touch_job(self, job_id: str, seen_at: datetime) -> None: ...
    def add_job_source(
        self, job_id: str, raw_item_id: int, source_id: int, url: str | None
    ) -> None: ...
    def jobs_for_rescore(self) -> list[tuple[str, ScoreInput]]: ...
    def update_scores(self, rows: list[tuple[str, float, dict[str, Any]]]) -> None: ...
    def expire_jobs(self, today: date) -> int: ...
    def quality_counts(self, since: datetime) -> QualityCounts: ...
    def push_subscriptions(self) -> list[dict[str, Any]]: ...
    def delete_push_subscription(self, endpoint: str) -> None: ...
    def instagram_accounts(self) -> list[dict[str, Any]]: ...
    def update_instagram_account(
        self,
        account_id: int,
        *,
        status: str,
        error: str | None,
        last_media_id: str | None,
        checked_at: datetime,
    ) -> None: ...


# --------------------------------------------------------------------------- Postgres


def connect(url: str) -> psycopg.Connection[dict[str, Any]]:
    # autocommit: every statement commits unless wrapped in an explicit ``transaction()``.
    # prepare_threshold=None: Neon's pooled endpoint runs PgBouncer in transaction mode.
    return psycopg.connect(
        url, row_factory=dict_row, prepare_threshold=None, connect_timeout=20, autocommit=True
    )


class PgStore:
    """Plain-SQL store. Survives Neon dropping idle connections (scale-to-zero, pooler
    timeouts): before use, a connection idle for > ``PING_AFTER_S`` is pinged and
    transparently replaced if it is gone. Never reconnects inside a transaction."""

    PING_AFTER_S = 20.0

    def __init__(self, conn: psycopg.Connection[dict[str, Any]], url: str | None = None):
        self._conn = conn
        self._url = url
        self._last_used = time.monotonic()

    @property
    def conn(self) -> psycopg.Connection[dict[str, Any]]:
        c = self._conn
        if c.closed or c.broken:
            c = self._reconnect()
        elif (
            c.info.transaction_status == TransactionStatus.IDLE
            and time.monotonic() - self._last_used > self.PING_AFTER_S
        ):
            try:
                c.execute("select 1")
            except psycopg.OperationalError:
                c = self._reconnect()
        self._last_used = time.monotonic()
        return c

    def _reconnect(self) -> psycopg.Connection[dict[str, Any]]:
        if not self._url:
            raise psycopg.OperationalError("database connection lost and no URL to reconnect")
        log.warning("database connection lost, reconnecting")
        with contextlib.suppress(Exception):
            self._conn.close()
        self._conn = connect(self._url)
        return self._conn

    def close(self) -> None:
        with contextlib.suppress(Exception):
            self._conn.close()

    def transaction(self) -> Any:
        return self.conn.transaction()

    def _one(self, sql: str, params: tuple = ()) -> dict[str, Any] | None:
        with self.conn.transaction():
            return self.conn.execute(sql, params).fetchone()

    def _all(self, sql: str, params: tuple = ()) -> list[dict[str, Any]]:
        with self.conn.transaction():
            return self.conn.execute(sql, params).fetchall()

    def get_profile(self) -> Profile:
        row = self._one(
            "select skills, keywords, excluded_keywords, locations, weights "
            "from profile where id = 1"
        )
        return Profile(**row) if row else DEFAULT_PROFILE

    def source_ids(self) -> dict[str, tuple[int, bool]]:
        return {
            r["name"]: (r["id"], r["enabled"])
            for r in self._all("select id, name, enabled from sources")
        }

    def last_success_started_at(self) -> datetime | None:
        row = self._one(
            "select max(started_at) as t from pipeline_runs where status in ('success', 'partial')"
        )
        return row["t"] if row else None

    def previous_fetch_counts(self) -> dict[str, int]:
        row = self._one(
            "select stats from pipeline_runs where status in ('success', 'partial') "
            "order by started_at desc limit 1"
        )
        sources = (row or {}).get("stats", {}).get("sources", {})
        return {name: int(s.get("fetched", 0)) for name, s in sources.items()}

    def start_run(self) -> tuple[int, datetime]:
        with self.conn.transaction():
            # A run killed mid-way (timeout, crash) never finishes; close it out.
            self.conn.execute(
                "update pipeline_runs set status = 'failed', finished_at = now(), "
                "error = 'abandoned: run did not finish' "
                "where status = 'running' and started_at < now() - interval '1 hour'"
            )
        row = self._one("insert into pipeline_runs default values returning id, started_at")
        assert row
        return row["id"], row["started_at"]

    def finish_run(
        self, run_id: int, status: str, stats: dict, quality: dict, error: str | None
    ) -> None:
        with self.conn.transaction():
            self.conn.execute(
                "update pipeline_runs set finished_at = now(), status = %s, stats = %s, "
                "quality = %s, error = %s where id = %s",
                (status, Jsonb(stats), Jsonb(quality), error, run_id),
            )

    def insert_raw_items(self, source_id: int, items: list[RawItem]) -> int:
        inserted = 0
        with self.conn.transaction():
            for it in items:
                cur = self.conn.execute(
                    "insert into raw_items (source_id, external_id, content_hash, payload) "
                    "values (%s, %s, %s, %s) on conflict (content_hash) do nothing",
                    (
                        source_id,
                        it.external_id,
                        it.content_hash,
                        Jsonb({"item": it.model_dump(mode="json")}),
                    ),
                )
                inserted += cur.rowcount
        return inserted

    def pending_items(self, source_names: list[str], limit: int) -> list[PendingItem]:
        rows = self._all(
            "select r.id, r.source_id, s.name, r.payload from raw_items r "
            "join sources s on s.id = r.source_id "
            "where r.processed_at is null and r.error is null and s.name = any(%s) "
            "order by r.fetched_at, r.id limit %s",
            (source_names, limit),
        )
        return [PendingItem(r["id"], r["source_id"], r["name"], r["payload"]) for r in rows]

    def mark_processed(self, raw_item_id: int, extraction: dict[str, Any] | None) -> None:
        self.conn.execute(
            "update raw_items set processed_at = now(), error = null, "
            "payload = payload || jsonb_build_object('_extraction', %s::jsonb) where id = %s",
            (Jsonb(extraction) if extraction is not None else None, raw_item_id),
        )

    def mark_failed(self, raw_item_id: int, error: str) -> None:
        with self.conn.transaction():
            self.conn.execute(
                "update raw_items set error = %s where id = %s", (error[:2000], raw_item_id)
            )

    def candidates(self, company_norm: str, since: datetime) -> list[Candidate]:
        rows = self.conn.execute(
            "select id::text as id, company_norm, title from jobs "
            "where company_norm = %s and last_seen_at >= %s",
            (company_norm, since),
        ).fetchall()
        return [Candidate(r["id"], r["company_norm"], r["title"]) for r in rows]

    def insert_job(self, job: NewJob) -> str:
        row = self.conn.execute(
            "insert into jobs (title, company, company_norm, location, country, is_remote, "
            "work_type, is_paid, duration_months, deadline, summary, skills, url, posted_at, "
            "first_seen_at, last_seen_at, dedup_key, score, score_breakdown) values "
            "(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id::text as id",
            (
                job.title, job.company, job.company_norm, job.location, job.country, job.is_remote,
                job.work_type, job.is_paid, job.duration_months, job.deadline, job.summary,
                job.skills, job.url, job.posted_at, job.seen_at, job.seen_at, job.dedup_key,
                job.score, Jsonb(job.score_breakdown),
            ),
        ).fetchone()  # fmt: skip
        assert row
        return row["id"]

    def touch_job(self, job_id: str, seen_at: datetime) -> None:
        self.conn.execute(
            "update jobs set last_seen_at = greatest(last_seen_at, %s) where id = %s",
            (seen_at, job_id),
        )

    def add_job_source(
        self, job_id: str, raw_item_id: int, source_id: int, url: str | None
    ) -> None:
        self.conn.execute(
            "insert into job_sources (job_id, raw_item_id, source_id, url) values (%s,%s,%s,%s) "
            "on conflict do nothing",
            (job_id, raw_item_id, source_id, url),
        )

    def jobs_for_rescore(self) -> list[tuple[str, ScoreInput]]:
        rows = self._all(
            "select id::text as id, title, location, is_remote, work_type, is_paid, deadline, "
            "skills, posted_at, first_seen_at from jobs where triage = 'new'"
        )
        return [(r.pop("id"), ScoreInput(**r)) for r in rows]

    def update_scores(self, rows: list[tuple[str, float, dict[str, Any]]]) -> None:
        with self.conn.transaction(), self.conn.cursor() as cur:
            cur.executemany(
                "update jobs set score = %s, score_breakdown = %s where id = %s",
                [(s, Jsonb(b), i) for i, s, b in rows],
            )

    def expire_jobs(self, today: date) -> int:
        with self.conn.transaction():
            cur = self.conn.execute(
                "update jobs set triage = 'dismissed' where triage = 'new' and deadline < %s",
                (today,),
            )
            return cur.rowcount

    def quality_counts(self, since: datetime) -> QualityCounts:
        row = self._one(
            "select count(*) filter (where last_seen_at >= %s) as touched, "
            # A job has a link if it has an application url or any source link (e.g. the
            # Instagram post it came from, when the post gives no registration link).
            "count(*) filter (where last_seen_at >= %s and (coalesce(company, '') = '' "
            "or (coalesce(url, '') = '' and not exists (select 1 from job_sources js "
            "where js.job_id = jobs.id and coalesce(js.url, '') <> '')))) as missing, "
            "count(*) filter (where triage = 'new' and deadline < (now() at time zone "
            "'Asia/Jakarta')::date) as stale from jobs",
            (since, since),
        )
        assert row
        return QualityCounts(row["touched"], row["missing"], row["stale"])

    def push_subscriptions(self) -> list[dict[str, Any]]:
        return self._all("select endpoint, keys from push_subscriptions")

    def delete_push_subscription(self, endpoint: str) -> None:
        with self.conn.transaction():
            self.conn.execute("delete from push_subscriptions where endpoint = %s", (endpoint,))

    def instagram_accounts(self) -> list[dict[str, Any]]:
        return self._all(
            "select id, username, enabled, last_media_id from instagram_accounts order by id"
        )

    def update_instagram_account(
        self,
        account_id: int,
        *,
        status: str,
        error: str | None,
        last_media_id: str | None,
        checked_at: datetime,
    ) -> None:
        with self.conn.transaction():
            self.conn.execute(
                "update instagram_accounts set last_status = %s, last_error = %s, "
                "last_media_id = %s, last_checked_at = %s where id = %s",
                (status, error, last_media_id, checked_at, account_id),
            )


# --------------------------------------------------------------------------- in-memory


@dataclass
class MemoryStore:
    """In-memory Store for --dry-run and tests. Mirrors PgStore semantics."""

    profile: Profile = field(default_factory=lambda: DEFAULT_PROFILE)
    sources: dict[str, tuple[int, bool]] = field(
        default_factory=lambda: {
            "gmail-job-alerts": (1, True),
            "greenhouse": (2, True),
            "lever": (3, True),
            "instagram": (5, True),
        }
    )
    existing_hashes: set[str] = field(default_factory=set)
    raw: dict[int, dict[str, Any]] = field(default_factory=dict)
    jobs: dict[str, dict[str, Any]] = field(default_factory=dict)
    job_sources: list[tuple[str, int, int, str | None]] = field(default_factory=list)
    runs: list[dict[str, Any]] = field(default_factory=list)
    subscriptions: list[dict[str, Any]] = field(default_factory=list)
    ig_accounts: list[dict[str, Any]] = field(default_factory=list)
    _ids: Iterator[int] = field(default_factory=lambda: itertools.count(1))

    @contextmanager
    def transaction(self) -> Iterator[None]:
        with nullcontext():
            yield

    def get_profile(self) -> Profile:
        return self.profile

    def source_ids(self) -> dict[str, tuple[int, bool]]:
        return self.sources

    def last_success_started_at(self) -> datetime | None:
        done = [r["started_at"] for r in self.runs if r["status"] in ("success", "partial")]
        return max(done) if done else None

    def previous_fetch_counts(self) -> dict[str, int]:
        done = [r for r in self.runs if r["status"] in ("success", "partial")]
        if not done:
            return {}
        return {n: s.get("fetched", 0) for n, s in done[-1]["stats"].get("sources", {}).items()}

    def start_run(self) -> tuple[int, datetime]:
        from datetime import UTC

        started = datetime.now(UTC)
        self.runs.append({"id": len(self.runs) + 1, "started_at": started, "status": "running"})
        return len(self.runs), started

    def finish_run(
        self, run_id: int, status: str, stats: dict, quality: dict, error: str | None
    ) -> None:
        self.runs[run_id - 1].update(status=status, stats=stats, quality=quality, error=error)

    def insert_raw_items(self, source_id: int, items: list[RawItem]) -> int:
        n = 0
        for it in items:
            if it.content_hash in self.existing_hashes:
                continue
            self.existing_hashes.add(it.content_hash)
            rid = next(self._ids)
            name = next(k for k, (i, _) in self.sources.items() if i == source_id)
            self.raw[rid] = {
                "source_id": source_id,
                "source_name": name,
                "payload": {"item": it.model_dump(mode="json")},
                "processed": False,
                "error": None,
            }
            n += 1
        return n

    def pending_items(self, source_names: list[str], limit: int) -> list[PendingItem]:
        out = [
            PendingItem(rid, r["source_id"], r["source_name"], r["payload"])
            for rid, r in self.raw.items()
            if not r["processed"] and r["error"] is None and r["source_name"] in source_names
        ]
        return out[:limit]

    def mark_processed(self, raw_item_id: int, extraction: dict[str, Any] | None) -> None:
        r = self.raw[raw_item_id]
        r["processed"] = True
        r["payload"] = {**r["payload"], "_extraction": extraction}

    def mark_failed(self, raw_item_id: int, error: str) -> None:
        self.raw[raw_item_id]["error"] = error

    def candidates(self, company_norm: str, since: datetime) -> list[Candidate]:
        return [
            Candidate(jid, j["company_norm"], j["title"])
            for jid, j in self.jobs.items()
            if j["company_norm"] == company_norm and j["last_seen_at"] >= since
        ]

    def insert_job(self, job: NewJob) -> str:
        jid = str(uuid.uuid4())
        self.jobs[jid] = {
            **job.__dict__,
            "first_seen_at": job.seen_at,
            "last_seen_at": job.seen_at,
            "triage": "new",
        }
        return jid

    def touch_job(self, job_id: str, seen_at: datetime) -> None:
        j = self.jobs[job_id]
        j["last_seen_at"] = max(j["last_seen_at"], seen_at)

    def add_job_source(
        self, job_id: str, raw_item_id: int, source_id: int, url: str | None
    ) -> None:
        self.job_sources.append((job_id, raw_item_id, source_id, url))

    def jobs_for_rescore(self) -> list[tuple[str, ScoreInput]]:
        return [
            (jid, ScoreInput.model_validate(j, from_attributes=False))
            for jid, j in self.jobs.items()
            if j["triage"] == "new"
        ]

    def update_scores(self, rows: list[tuple[str, float, dict[str, Any]]]) -> None:
        for jid, s, b in rows:
            self.jobs[jid].update(score=s, score_breakdown=b)

    def expire_jobs(self, today: date) -> int:
        n = 0
        for j in self.jobs.values():
            if j["triage"] == "new" and j["deadline"] and j["deadline"] < today:
                j["triage"] = "dismissed"
                n += 1
        return n

    def quality_counts(self, since: datetime) -> QualityCounts:
        touched = [j for j in self.jobs.values() if j["last_seen_at"] >= since]
        linked = {jid for jid, _, _, url in self.job_sources if url}
        missing = sum(
            1
            for jid, j in self.jobs.items()
            if j["last_seen_at"] >= since
            and (not j["company"] or (not j["url"] and jid not in linked))
        )
        today = datetime.now(ZoneInfo("Asia/Jakarta")).date()
        stale = sum(
            1
            for j in self.jobs.values()
            if j["triage"] == "new" and j["deadline"] and j["deadline"] < today
        )
        return QualityCounts(len(touched), missing, stale)

    def push_subscriptions(self) -> list[dict[str, Any]]:
        return list(self.subscriptions)

    def delete_push_subscription(self, endpoint: str) -> None:
        self.subscriptions = [s for s in self.subscriptions if s["endpoint"] != endpoint]

    def instagram_accounts(self) -> list[dict[str, Any]]:
        return [dict(a) for a in self.ig_accounts]

    def update_instagram_account(
        self,
        account_id: int,
        *,
        status: str,
        error: str | None,
        last_media_id: str | None,
        checked_at: datetime,
    ) -> None:
        for a in self.ig_accounts:
            if a["id"] == account_id:
                a.update(
                    last_status=status,
                    last_error=error,
                    last_media_id=last_media_id,
                    last_checked_at=checked_at,
                )
