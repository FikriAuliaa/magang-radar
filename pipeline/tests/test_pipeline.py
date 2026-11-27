from datetime import UTC, date, datetime

from magang_radar.db import MemoryStore
from magang_radar.extract import BudgetExhausted, ExtractionError, HeuristicExtractor
from magang_radar.pipeline import run_pipeline
from magang_radar.sources.base import FetchResult, Source, TitleFilter
from magang_radar.sources.greenhouse import parse_board
from magang_radar.sources.lever import parse_postings

FILTER = TitleFilter(["intern"], ["senior"])
NOW = datetime(2026, 11, 27, 3, 0, tzinfo=UTC)


class StaticSource(Source):
    def __init__(self, kind, name, result=None, error=None):
        self.kind, self.name, self.result, self.error = kind, name, result, error

    def fetch(self):
        if self.error:
            raise self.error
        return self.result


class CountingExtractor(HeuristicExtractor):
    def __init__(self, budget=1000, fail_titles=()):
        self.calls, self.budget, self.fail_titles = 0, budget, set(fail_titles)

    def extract(self, item, today):
        if self.calls >= self.budget:
            raise BudgetExhausted()
        self.calls += 1
        if item.title_hint in self.fail_titles:
            raise ExtractionError("boom")
        return super().extract(item, today)


def sources(greenhouse_board, lever_postings):
    return [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        ),
        StaticSource("lever", "lever", parse_postings(lever_postings, "Contoh Data", FILTER)),
    ]


def test_end_to_end_merges_cross_source_duplicates(greenhouse_board, lever_postings):
    store = MemoryStore()
    ex = CountingExtractor()
    res = run_pipeline(store, sources(greenhouse_board, lever_postings), ex, now=NOW)

    assert res.status == "success"
    titles = sorted(j["title"] for j in store.jobs.values())
    assert titles == ["Automation Intern", "Data Engineering Intern", "Machine Learning Intern"]
    # The Lever copy of "Data Engineering Intern" merged into the Greenhouse job: 2 lineage rows.
    de = next(jid for jid, j in store.jobs.items() if j["title"] == "Data Engineering Intern")
    assert sum(1 for js in store.job_sources if js[0] == de) == 2
    # ...and it was merged before extraction, so only 3 LLM-equivalent calls happened.
    assert ex.calls == 3
    assert res.stats["totals"]["jobs_merged"] == 1
    assert res.stats["totals"]["merged_before_llm"] == 1
    assert all(0 <= j["score"] <= 100 for j in store.jobs.values())
    assert res.quality["status"] == "pass"


def test_second_run_is_idempotent(greenhouse_board, lever_postings):
    store = MemoryStore()
    run_pipeline(store, sources(greenhouse_board, lever_postings), CountingExtractor(), now=NOW)
    ex = CountingExtractor()
    res = run_pipeline(store, sources(greenhouse_board, lever_postings), ex, now=NOW)
    assert res.stats["totals"]["raw_new"] == 0
    assert ex.calls == 0
    assert len(store.jobs) == 3


def test_failing_source_makes_run_partial_not_failed(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        ),
        StaticSource("lever", "lever", error=RuntimeError("lever down")),
    ]
    res = run_pipeline(store, srcs, CountingExtractor(), now=NOW)
    assert res.status == "partial"
    assert len(store.jobs) == 2
    assert "lever down" in res.stats["sources"]["lever"]["errors"][0]


def test_extraction_failure_is_recorded_and_run_continues(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    res = run_pipeline(
        store, srcs, CountingExtractor(fail_titles={"Machine Learning Intern"}), now=NOW
    )
    assert res.stats["totals"]["failed"] == 1
    assert [r["error"] for r in store.raw.values() if r["error"]] == ["boom"]
    assert len(store.jobs) == 1


def test_budget_exhaustion_defers_items_to_next_run(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    res = run_pipeline(store, srcs, CountingExtractor(budget=1), now=NOW)
    assert res.stats["deferred_by_budget"] == 1
    assert len(store.jobs) == 1
    res2 = run_pipeline(store, srcs, CountingExtractor(budget=5), now=NOW)
    assert res2.stats["totals"]["extracted"] == 1
    assert len(store.jobs) == 2


def test_expired_jobs_are_dismissed(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    later = datetime(2026, 12, 20, 3, 0, tzinfo=UTC)  # after the 2026-12-15 deadline
    res = run_pipeline(store, srcs, CountingExtractor(), now=later)
    expired = [j for j in store.jobs.values() if j["deadline"] == date(2026, 12, 15)]
    assert expired and all(j["triage"] == "dismissed" and j["score"] == 0 for j in expired)
    assert res.stats["expired"] == 1
    assert res.quality["status"] == "pass"


def test_disabled_source_is_skipped(greenhouse_board):
    store = MemoryStore()
    store.sources["greenhouse"] = (2, False)
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    res = run_pipeline(store, srcs, CountingExtractor(), now=NOW)
    assert res.status == "success" and not store.jobs


def test_empty_source_result():
    res = run_pipeline(
        MemoryStore(), [StaticSource("lever", "lever", FetchResult())], CountingExtractor(), now=NOW
    )
    assert res.status == "success"


def test_email_alert_merges_into_api_job_via_lineage(greenhouse_board):
    """A LinkedIn alert for a job already ingested from Greenhouse adds lineage, not a new job."""
    import re

    from magang_radar.sources.gmail_imap import EmailMeta, JobCard, SenderRule, card_to_item

    rule = SenderRule(platform="linkedin", job_link=re.compile(r"jobs/view/(\d+)"), layout="dot")
    card = JobCard(
        title="Data Engineering Intern",
        company="PT Contoh Data Indonesia",  # normalizes to the same company as "Contoh Data"
        location="Jakarta, Indonesia",
        remote=False,
        url="https://www.linkedin.com/jobs/view/4100000009",
        job_id="4100000009",
        lines=["Data Engineering Intern", "PT Contoh Data Indonesia · Jakarta, Indonesia"],
        html="",
    )
    email_item = card_to_item(card, rule, EmailMeta("<m@x>", "alert", "a@linkedin.com", NOW))
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        ),
        StaticSource("email", "gmail-job-alerts", FetchResult(items=[email_item], fetched=1)),
    ]
    ex = CountingExtractor()
    res = run_pipeline(store, srcs, ex, now=NOW)

    de = [jid for jid, j in store.jobs.items() if j["title"] == "Data Engineering Intern"]
    assert len(de) == 1
    lineage = {sid for jid, _rid, sid, _url in store.job_sources if jid == de[0]}
    assert lineage == {2, 1}  # greenhouse + gmail source ids
    assert res.stats["sources"]["gmail-job-alerts"]["jobs_merged"] == 1
    assert ex.calls == 2  # the email copy never reached the extractor


class RecordingNotifier:
    def __init__(self):
        self.payloads = []

    def send_all(self, store, payload):
        self.payloads.append(payload)
        return {"sent": 1, "removed": 0, "failed": 0}


def test_push_sent_once_for_matching_new_jobs(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    n = RecordingNotifier()
    res = run_pipeline(store, srcs, CountingExtractor(), now=NOW, push_min_score=0, notifier=n)
    assert len(n.payloads) == 1
    assert n.payloads[0]["body"].startswith("🎯 2 lowongan baru cocok hari ini")
    assert res.stats["push"]["sent"] == 1


def test_no_push_when_nothing_matches(greenhouse_board):
    store = MemoryStore()
    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    n = RecordingNotifier()
    res = run_pipeline(store, srcs, CountingExtractor(), now=NOW, push_min_score=101, notifier=n)
    assert n.payloads == [] and res.stats["push"]["message"] is None


def test_push_failure_does_not_fail_run(greenhouse_board):
    class Broken:
        def send_all(self, store, payload):
            raise RuntimeError("push service down")

    srcs = [
        StaticSource(
            "greenhouse", "greenhouse", parse_board(greenhouse_board, "Contoh Data", FILTER)
        )
    ]
    res = run_pipeline(
        MemoryStore(), srcs, CountingExtractor(), now=NOW, push_min_score=0, notifier=Broken()
    )
    assert res.status == "success" and "push service down" in res.stats["push"]["error"]
