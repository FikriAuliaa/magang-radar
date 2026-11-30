"""Instagram source tests: Graph API responses are mocked with httpx.MockTransport (no network)."""

import json
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest

from magang_radar.db import MemoryStore
from magang_radar.sources.instagram import (
    GraphClient,
    GraphError,
    InstagramSource,
    caption_wanted,
    image_urls,
    media_to_item,
    normalize_username,
    redact,
)

FIX = Path(__file__).parent / "fixtures" / "instagram"
NOW = datetime(2026, 11, 30, 0, 0, tzinfo=UTC)
TOKEN = "EAAB-secret-token-value"


def load(name):
    return json.loads((FIX / name).read_text())


def transport(routes, calls):
    """routes: username -> list of responses (dicts) served page by page; or a single error dict."""

    def handler(request: httpx.Request) -> httpx.Response:
        fields = request.url.params["fields"]
        assert request.url.params["access_token"] == TOKEN
        username = fields.split("business_discovery.username(")[1].split(")")[0]
        calls.append(fields)
        pages = routes[username]
        if isinstance(pages, dict):
            return httpx.Response(400, json=pages)
        page = (
            1 if "after(CURSOR_PAGE_2)" in fields else 2 if "after(CURSOR_PAGE_3)" in fields else 0
        )
        if page >= len(pages):
            return httpx.Response(200, json={"business_discovery": {"media": {"data": []}}})
        return httpx.Response(200, json=pages[page])

    return httpx.MockTransport(handler)


def make(routes, accounts, keywords=("data", "machine learning"), excluded=("senior",)):
    calls: list[str] = []
    client = GraphClient(
        "17841412911937457", TOKEN, http=httpx.Client(transport=transport(routes, calls))
    )
    store = MemoryStore()
    store.ig_accounts = accounts
    src = InstagramSource(
        store, client, list(keywords), list(excluded), sleep=lambda s: None, now=lambda: NOW
    )
    return src, store, calls


def acc(id_, username, last=None):
    return {"id": id_, "username": username, "enabled": True, "last_media_id": last}


def test_parse_media_and_images():
    page = load("page1.json")["business_discovery"]["media"]["data"]
    carousel, image, video = page
    assert image_urls(carousel) == [
        "https://scontent.example.cdninstagram.com/v/a1.jpg",
        "https://scontent.example.cdninstagram.com/v/a2.jpg",
    ]
    assert image_urls(image) == ["https://scontent.example.cdninstagram.com/v/b1.jpg"]
    assert image_urls(video) == []

    item = media_to_item(carousel, "maganginfo_")
    assert item.source_kind == "instagram" and item.external_id == "instagram:18001"
    assert item.url is None  # the application link comes from extraction
    assert item.payload["permalink"] == "https://www.instagram.com/p/FAKE18001/"
    assert item.payload["media_type"] == "CAROUSEL_ALBUM"
    assert item.posted_at == datetime(2026, 11, 29, 3, 0, tzinfo=UTC)
    assert "Data Engineer Intern" in item.text and "@maganginfo_" in item.text
    # content hash covers caption and permalink (via text) and is stable
    assert item.content_hash == media_to_item(carousel, "maganginfo_").content_hash


def test_new_account_reads_first_page_and_paginates_until_limit():
    src, store, calls = make(
        {"maganginfo_": [load("page1.json"), load("page2.json")]}, [acc(1, "maganginfo_")]
    )
    res = src.fetch()
    assert res.fetched == 5  # 3 + 2: both pages, under the 25-post cap for a new account
    assert len(calls) == 3  # page 1, page 2, then an empty page 3
    assert "media.limit(25)" in calls[0] and "media.after(CURSOR_PAGE_2)" in calls[1]
    a = store.ig_accounts[0]
    assert (
        a["last_media_id"] == "18001" and a["last_status"] == "ok" and a["last_checked_at"] == NOW
    )


def test_stops_at_last_media_id():
    src, _store, calls = make(
        {"maganginfo_": [load("page1.json"), load("page2.json")]},
        [acc(1, "maganginfo_", last="17980")],
    )
    res = src.fetch()
    ids = [i.payload["media_id"] for i in res.items] + ["skipped"] * res.skipped
    assert res.fetched == 4  # 18001, 18002, 18003, 17990; stops at 17980
    assert "17980" not in ids
    assert len(calls) == 2


def test_no_new_posts_keeps_cursor():
    src, store, _ = make(
        {"maganginfo_": [load("page1.json")]}, [acc(1, "maganginfo_", last="18001")]
    )
    res = src.fetch()
    assert res.fetched == 0 and res.items == []
    assert store.ig_accounts[0]["last_media_id"] == "18001"


def test_excluded_caption_without_profile_keyword_is_skipped():
    src, _, _ = make({"maganginfo_": [load("page1.json")]}, [acc(1, "maganginfo_", last="17990")])
    res = src.fetch()
    kept = [i.payload["media_id"] for i in res.items]
    assert kept == ["18001", "18003"]  # 18002 says "Senior" and nothing about data -> skipped
    assert res.skipped == 1


def test_caption_filter_rule():
    assert caption_wanted("Data Analyst Intern, mentor senior", ["data"], ["senior"])
    assert not caption_wanted("Beauty advisor, senior mentor", ["data"], ["senior"])
    assert caption_wanted("Anything without excluded words", ["data"], ["senior"])


def test_account_errors_are_recorded_and_others_continue():
    routes = {"hilang": load("error_not_found.json"), "maganginfo_": [load("page1.json")]}
    src, store, _ = make(routes, [acc(1, "hilang"), acc(2, "maganginfo_", last="18003")])
    res = src.fetch()
    assert store.ig_accounts[0]["last_status"] == "not_found"
    assert store.ig_accounts[1]["last_status"] == "ok"
    assert res.fetched == 2 and any("hilang" in e for e in res.errors)


def test_permission_error_marks_account_error():
    src, store, _ = make({"maganginfo_": load("error_permission.json")}, [acc(1, "maganginfo_")])
    res = src.fetch()
    assert store.ig_accounts[0]["last_status"] == "error"
    assert "(#10)" in store.ig_accounts[0]["last_error"]
    assert res.errors


def test_expired_token_stops_source_with_warning():
    routes = {"a": load("error_token.json"), "b": [load("page1.json")]}
    src, store, calls = make(routes, [acc(1, "a"), acc(2, "b")])
    res = src.fetch()
    assert res.token_invalid and res.warnings and "token" in res.warnings[0].lower()
    assert len(calls) == 1  # does not hammer the API with a dead token
    assert store.ig_accounts[0].get("last_status") is None  # token problem, not the account's fault


def test_rate_limit_stops_politely():
    routes = {"a": load("error_rate_limit.json"), "b": [load("page1.json")]}
    src, _, calls = make(routes, [acc(1, "a"), acc(2, "b")])
    res = src.fetch()
    assert res.rate_limited and len(calls) == 1 and "rate limited" in res.errors[0]


def test_disabled_accounts_are_ignored():
    src, _, calls = make(
        {"maganginfo_": [load("page1.json")]}, [{**acc(1, "maganginfo_"), "enabled": False}]
    )
    assert src.fetch().fetched == 0 and calls == []


def test_token_never_leaks_into_errors():
    def boom(request):
        raise httpx.ConnectError(f"failed {request.url}")

    client = GraphClient("1", TOKEN, http=httpx.Client(transport=httpx.MockTransport(boom)))
    with pytest.raises(GraphError) as exc:
        client.discover("maganginfo_")
    assert TOKEN not in str(exc.value) and "<redacted>" in str(exc.value)
    assert (
        redact("https://x/?a=1&access_token=abc&b=2")
        == "https://x/?a=1&access_token=<redacted>&b=2"
    )


@pytest.mark.parametrize(
    ("raw", "expected"), [("@MaganGinfo_", "maganginfo_"), (" infoloker.jatim ", "infoloker.jatim")]
)
def test_normalize_username(raw, expected):
    assert normalize_username(raw) == expected


def debug_transport(data, calls):
    def handler(request):
        calls.append(request.url.path)
        if request.url.path.endswith("/debug_token"):
            assert request.url.params["access_token"] == "APP|SECRET"
            return httpx.Response(200, json={"data": data})
        return httpx.Response(200, json=load("page1.json"))

    return httpx.MockTransport(handler)


def make_with_token(data):
    calls: list[str] = []
    client = GraphClient("1784", TOKEN, http=httpx.Client(transport=debug_transport(data, calls)))
    store = MemoryStore()
    store.ig_accounts = [acc(1, "maganginfo_", last="18003")]
    src = InstagramSource(
        store, client, ["data"], ["senior"], app_id="APP", app_secret="SECRET",
        sleep=lambda s: None, now=lambda: NOW,
    )  # fmt: skip
    return src, calls


def test_page_token_that_never_expires_is_reported_without_warning():
    far = int(datetime(2027, 2, 28, tzinfo=UTC).timestamp())
    src, _ = make_with_token(
        {
            "type": "PAGE",
            "is_valid": True,
            "expires_at": 0,
            "data_access_expires_at": far,
            "scopes": ["instagram_basic"],
        }
    )
    res = src.fetch()
    assert res.token == {
        "type": "PAGE",
        "is_valid": True,
        "expires_at": None,
        "data_access_expires_at": "2027-02-28T00:00:00+00:00",
        "scopes": ["instagram_basic"],
    }
    assert res.warnings == [] and res.fetched == 2


def test_data_access_expiring_soon_warns_but_still_fetches():
    soon = int(datetime(2026, 12, 5, tzinfo=UTC).timestamp())
    src, _ = make_with_token(
        {"type": "PAGE", "is_valid": True, "expires_at": 0, "data_access_expires_at": soon}
    )
    res = src.fetch()
    assert any("data access expires in 5 days" in w for w in res.warnings) and res.fetched == 2


def test_invalid_token_detected_up_front_skips_all_accounts():
    src, calls = make_with_token({"type": "PAGE", "is_valid": False})
    res = src.fetch()
    assert res.token_invalid and res.fetched == 0
    assert calls == ["/v27.0/debug_token"]
