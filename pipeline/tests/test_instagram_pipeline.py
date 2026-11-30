"""Instagram extraction (multi-position, image fallback) and cross-source dedup."""

import json
from datetime import UTC, date, datetime
from pathlib import Path
from types import SimpleNamespace

import anthropic
import httpx

from magang_radar.db import MemoryStore
from magang_radar.extract import ExtractedJobList, LLMExtractor
from magang_radar.models import ExtractedJob, RawItem
from magang_radar.pipeline import run_pipeline
from magang_radar.sources.base import FetchResult, Source, TitleFilter
from magang_radar.sources.greenhouse import parse_board
from magang_radar.sources.instagram import media_to_item

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 11, 30, 3, 0, tzinfo=UTC)
TODAY = date(2026, 11, 30)


def posts():
    return json.loads((FIX / "instagram" / "page1.json").read_text())["business_discovery"][
        "media"
    ]["data"]


def job(title, company="PT Contoh Data Nusantara", **kw):
    base = dict(
        title=title,
        company=company,
        location="Surabaya",
        is_remote=None,
        work_type="internship",
        is_paid=True,
        duration_months=6,
        deadline=date(2026, 12, 15),
        skills=["SQL", "Python"],
        summary_id="Magang.",
        url="https://forms.example.com/contoh-data",
    )
    base.update(kw)
    return ExtractedJob(**base)


# ------------------------------------------------------------------ LLM extractor


class FakeMessages:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        out = self.outcomes.pop(0)
        if isinstance(out, Exception):
            raise out
        return SimpleNamespace(
            parsed_output=ExtractedJobList(jobs=out),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=200),
        )


def extractor(*outcomes, max_calls=10, images=True):
    client = SimpleNamespace(messages=FakeMessages(outcomes))
    ex = LLMExtractor(client=client, max_calls=max_calls, instagram_images=images)  # type: ignore[arg-type]
    return ex, client.messages


def test_caption_with_several_positions_returns_one_job_each():
    item = media_to_item(posts()[0], "maganginfo_")
    ex, msgs = extractor(
        [job("Data Analyst Intern"), job("Data Engineer Intern"), job("UI/UX Designer Intern")]
    )
    jobs = ex.extract_many(item, TODAY)
    assert [j.title for j in jobs] == [
        "Data Analyst Intern",
        "Data Engineer Intern",
        "UI/UX Designer Intern",
    ]
    call = msgs.calls[0]
    assert "Instagram post" in call["system"] and "Never use" in call["system"]
    assert call["output_format"] is ExtractedJobList
    assert isinstance(call["messages"][0]["content"], str)  # caption only, no images needed
    assert ex.usage.calls == 1


def test_images_are_used_only_when_caption_is_not_enough():
    item = media_to_item(posts()[0], "maganginfo_")
    ex, msgs = extractor([job("Data Intern", company=None)], [job("Data Intern")])
    jobs = ex.extract_many(item, TODAY)
    assert jobs[0].company == "PT Contoh Data Nusantara"
    content = msgs.calls[1]["messages"][0]["content"]
    images = [c for c in content if c["type"] == "image"]
    assert [i["source"] for i in images] == [
        {"type": "url", "url": "https://scontent.example.cdninstagram.com/v/a1.jpg"},
        {"type": "url", "url": "https://scontent.example.cdninstagram.com/v/a2.jpg"},
    ]
    assert ex.usage.calls == 2  # both calls count toward MAX_LLM_CALLS


def test_images_are_off_by_default():
    item = media_to_item(posts()[0], "maganginfo_")
    ex, msgs = extractor([job("Data Intern", company=None)], images=False)
    assert [j.company for j in ex.extract_many(item, TODAY)] == [None]
    assert len(msgs.calls) == 1 and ex.usage.calls == 1
    assert LLMExtractor(client=None).instagram_images is False  # type: ignore[arg-type]


def test_image_failure_keeps_caption_result():
    item = media_to_item(posts()[0], "maganginfo_")
    req = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    err = anthropic.BadRequestError(
        "could not fetch image", response=httpx.Response(400, request=req), body=None
    )
    ex, _ = extractor([job("Data Intern", company=None)], err)
    assert [j.title for j in ex.extract_many(item, TODAY)] == ["Data Intern"]


def test_video_without_images_never_triggers_image_call():
    item = media_to_item(posts()[2], "maganginfo_")
    ex, msgs = extractor([])
    assert ex.extract_many(item, TODAY) == [] and len(msgs.calls) == 1


# ------------------------------------------------------------------ pipeline


class StaticSource(Source):
    def __init__(self, kind, name, items):
        self.kind, self.name, self.items = kind, name, items

    def fetch(self):
        return FetchResult(items=self.items, fetched=len(self.items))


class ScriptedExtractor:
    """Returns prepared jobs per Instagram media id; plain extract() is not expected here."""

    def __init__(self, by_media):
        self.by_media = by_media
        self.calls = 0

    def extract_many(self, item, today):
        self.calls += 1
        return self.by_media.get(item.payload["media_id"], [])

    def extract(self, item, today):  # used by non-Instagram sources in mixed tests
        from magang_radar.extract import HeuristicExtractor

        return HeuristicExtractor().extract(item, today)


def ig_item(media, username):
    return media_to_item(media, username)


def test_multi_position_post_creates_jobs_linked_to_permalink():
    carousel, _, video = posts()
    store = MemoryStore()
    ex = ScriptedExtractor(
        {
            "18001": [
                job("Data Analyst Intern"),
                job("Data Engineer Intern"),
                job("UI/UX Designer Intern"),
            ],
            "18003": [],
        }
    )
    res = run_pipeline(
        store,
        [
            StaticSource(
                "instagram",
                "instagram",
                [ig_item(carousel, "maganginfo_"), ig_item(video, "maganginfo_")],
            )
        ],
        ex,
        now=NOW,
    )
    assert sorted(j["title"] for j in store.jobs.values()) == [
        "Data Analyst Intern",
        "Data Engineer Intern",
        "UI/UX Designer Intern",
    ]
    assert all(j["url"] == "https://forms.example.com/contoh-data" for j in store.jobs.values())
    links = {url for _, _, _, url in store.job_sources}
    assert links == {"https://www.instagram.com/p/FAKE18001/"}
    st = res.stats["sources"]["instagram"]
    assert st["jobs_new"] == 3 and st["no_jobs"] == 1 and st["extracted"] == 2
    cached = [r["payload"]["_extraction"] for r in store.raw.values()]
    assert {len(c["jobs"]) for c in cached} == {3, 0}


def test_same_job_reposted_by_two_accounts_is_merged():
    carousel = posts()[0]
    repost = {
        **carousel,
        "id": "29999",
        "permalink": "https://www.instagram.com/p/FAKE29999/",
        "caption": carousel["caption"] + "\nRepost",
    }
    store = MemoryStore()
    ex = ScriptedExtractor(
        {"18001": [job("Data Engineer Intern")], "29999": [job("Intern - Data Engineer")]}
    )
    res = run_pipeline(
        store,
        [
            StaticSource(
                "instagram",
                "instagram",
                [ig_item(carousel, "maganginfo_"), ig_item(repost, "infoloker.jatim")],
            )
        ],
        ex,
        now=NOW,
    )
    assert len(store.jobs) == 1
    assert {url for _, _, _, url in store.job_sources} == {
        "https://www.instagram.com/p/FAKE18001/",
        "https://www.instagram.com/p/FAKE29999/",
    }
    assert res.stats["sources"]["instagram"]["jobs_merged"] == 1


def test_instagram_post_merges_into_job_from_greenhouse():
    board = json.loads((FIX / "greenhouse_board.json").read_text())
    gh = parse_board(board, "Contoh Data", TitleFilter(["intern"], ["senior"])).items
    store = MemoryStore()
    ex = ScriptedExtractor(
        {"18001": [job("Data Engineering Intern", company="PT Contoh Data Indonesia")]}
    )
    run_pipeline(
        store,
        [
            StaticSource("greenhouse", "greenhouse", gh),
            StaticSource("instagram", "instagram", [ig_item(posts()[0], "maganginfo_")]),
        ],
        ex,
        now=NOW,
    )
    de = [jid for jid, j in store.jobs.items() if j["title"] == "Data Engineering Intern"]
    assert len(de) == 1
    lineage = {sid for jid, _, sid, _ in store.job_sources if jid == de[0]}
    assert lineage == {2, 5}  # greenhouse + instagram source ids


def test_raw_item_type_is_unchanged_for_other_sources():
    item = RawItem(source_kind="lever", source_name="lever", text="x", title_hint="Data Intern")
    assert item.payload.get("permalink") is None


def test_post_without_registration_link_still_counts_as_linked_in_quality():
    store = MemoryStore()
    ex = ScriptedExtractor({"18001": [job("Data Analyst Intern", url=None)]})
    res = run_pipeline(
        store,
        [StaticSource("instagram", "instagram", [ig_item(posts()[0], "maganginfo_")])],
        ex,
        now=NOW,
    )
    missing = next(c for c in res.quality["checks"] if c["name"] == "missing_company_or_url")
    assert missing["status"] == "pass" and missing["value"] == 0
