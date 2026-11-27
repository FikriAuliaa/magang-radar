from datetime import date

from magang_radar.sources.base import TitleFilter, html_to_text
from magang_radar.sources.greenhouse import parse_board
from magang_radar.sources.lever import parse_postings

FILTER = TitleFilter(["intern", "internship"], ["senior", "lead"])


def test_title_filter():
    assert FILTER.accepts("Data Engineering Intern")
    assert FILTER.accepts("Summer Internship - ML")
    assert not FILTER.accepts("Senior Data Engineer")
    assert not FILTER.accepts("Marketing Intern - Senior Program")
    assert not FILTER.accepts("Internal Tools Engineer")  # whole word: 'internal' != 'intern'


def test_html_to_text_unescapes_entities():
    assert html_to_text(
        "&lt;p&gt;Hello&lt;/p&gt;&lt;p&gt;World&lt;/p&gt;", unescape_first=True
    ) == ("Hello\nWorld")


def test_parse_greenhouse_board(greenhouse_board):
    res = parse_board(greenhouse_board, "Contoh Data", FILTER)
    assert res.fetched == 4
    assert [i.title_hint for i in res.items] == [
        "Data Engineering Intern",
        "Machine Learning Intern",
    ]
    first = res.items[0]
    assert first.source_kind == "greenhouse"
    assert first.external_id == "greenhouse:1001"
    assert first.company_hint == "Contoh Data"
    assert first.location_hint == "Jakarta, Indonesia"
    assert first.deadline_hint == date(2026, 12, 15)
    assert first.posted_at.isoformat() == "2026-11-25T09:00:00+07:00"
    assert "Build ETL pipelines with Python" in first.text
    assert "&lt;" not in first.text and "<p>" not in first.text
    assert res.items[1].remote_hint is True


def test_parse_lever_postings(lever_postings):
    res = parse_postings(lever_postings, "Contoh Data", FILTER)
    assert res.fetched == 3
    assert [i.title_hint for i in res.items] == ["Data Engineering Intern", "Automation Intern"]
    a, b = res.items
    assert a.external_id == "lever:aaaa-1111"
    assert a.url == "https://jobs.lever.co/contohdata/aaaa-1111"
    assert a.remote_hint is None  # hybrid
    assert b.remote_hint is True
    assert "Python and SQL" in a.text and "Monthly stipend" in a.text
    assert a.payload["commitment"] == "Internship"
    assert a.posted_at is not None and a.posted_at.tzinfo is not None


def test_content_hash_is_stable_and_source_scoped(greenhouse_board):
    a = parse_board(greenhouse_board, "Contoh Data", FILTER).items[0]
    b = parse_board(greenhouse_board, "Contoh Data", FILTER).items[0]
    assert a.content_hash == b.content_hash
    other = a.model_copy(update={"source_name": "other"})
    assert other.content_hash != a.content_hash
