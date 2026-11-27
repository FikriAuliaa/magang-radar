from datetime import UTC, date, datetime
from pathlib import Path

import pytest
import yaml

from magang_radar.main import CONFIG_DIR
from magang_radar.sources.gmail_imap import load_rules, parse_email, since_date

EMAILS = Path(__file__).parent / "fixtures" / "emails"
RULES = load_rules(yaml.safe_load((CONFIG_DIR / "email_senders.yaml").read_text()))


def parse(name, splitter=None):
    return parse_email((EMAILS / name).read_bytes(), RULES, splitter)


def summary(items):
    return [(i.title_hint, i.company_hint, i.location_hint, i.remote_hint) for i in items]


def test_linkedin_alert():
    platform, items = parse("linkedin_alert.eml")
    assert platform == "linkedin"
    assert summary(items) == [
        (
            "Data Engineering Intern",
            "PT Contoh Data Nusantara",
            "Surabaya, Jawa Timur, Indonesia",
            False,
        ),
        ("Machine Learning Intern", "Startup Fiktif", "Indonesia", True),
        ("Automation Intern", "Pabrik Rekaan", "Kota Sidoarjo", None),
    ]
    first = items[0]
    assert first.url == "https://www.linkedin.com/jobs/view/4100000001"  # tracking stripped
    assert first.external_id == "linkedin:4100000001"
    assert first.source_kind == "email" and first.source_name == "gmail-job-alerts"
    assert first.posted_at == datetime(2026, 11, 26, 0, 15, tzinfo=UTC)
    assert first.payload["email"]["subject"].startswith("Data Engineering Intern")
    assert "Aktif merekrut" in first.text


def test_jobstreet_alert_skips_footer_and_cta_links():
    platform, items = parse("jobstreet_alert.eml")
    assert platform == "jobstreet"
    assert summary(items) == [
        ("DATA ANALYST", "PT Contoh Analitika", "Surabaya, Jawa Timur", None),
        ("AI Engineer Intern", "Rekaan Teknologi, PT", "Sidoarjo, Jawa Timur", None),
        ("Senior Full Stack Developer", "PT Fiktif Solusi", "Jakarta Raya", None),
        ("IT Assistant", "PT Resort Rekaan", "Bali", None),
    ]
    assert "Rp 8.000.000" in items[0].text
    # No stable id in tracking links: id derives from the card, so it is deterministic.
    assert items[0].external_id == parse("jobstreet_alert.eml")[1][0].external_id


def test_glints_alert():
    platform, items = parse("glints_alert.eml")
    assert platform == "glints"
    assert summary(items) == [
        ("Data Entry Intern", "Toko Rekaan", "Gubeng", None),
        ("Python Developer", "CV Fiktif Digital", "Remote", True),
    ]
    assert items[0].external_id == "glints:11111111-2222-3333-4444-555555555555"


def test_unknown_sender_is_ignored():
    assert parse("unknown_sender.eml") == (None, [])


def test_known_sender_unknown_layout_without_splitter_yields_nothing():
    assert parse("kalibrr_unknown_layout.eml") == ("kalibrr", [])


def test_known_sender_unknown_layout_uses_llm_splitter():
    seen = []

    def splitter(text):
        seen.append(text)
        return [
            {
                "title": "Data Intern",
                "company": "PT Rekaan Kalibrr",
                "location": "Surabaya",
                "url": None,
                "snippet": None,
            },
            {"title": "Mystery", "company": None, "location": None, "url": None, "snippet": None},
        ]

    platform, items = parse("kalibrr_unknown_layout.eml", splitter)
    assert platform == "kalibrr"
    assert "Data Intern - PT Rekaan Kalibrr" in seen[0]
    assert summary(items) == [("Data Intern", "PT Rekaan Kalibrr", "Surabaya", None)]


def test_same_job_in_two_emails_hashes_identically():
    _, a = parse("linkedin_alert.eml")
    raw = (
        (EMAILS / "linkedin_alert.eml")
        .read_bytes()
        .replace(b"Subject: Data Engineering Intern", b"Subject: Another alert")
    )
    _, b = parse_email(raw, RULES)
    assert a[0].content_hash == b[0].content_hash


@pytest.mark.parametrize(
    ("last", "expected"),
    [(datetime(2026, 11, 27, 1, tzinfo=UTC), date(2026, 11, 26)), (None, None)],
)
def test_since_date(last, expected):
    got = since_date(last)
    if expected:
        assert got == expected
    else:
        assert (datetime.now(UTC).date() - got).days == 3


def test_jobstreet_2026_whole_card_links():
    platform, items = parse("jobstreet_alert_2026.eml")
    assert platform == "jobstreet"
    assert summary(items) == [
        ("Junior Data Engineer", "PT Contoh Pipa Data", "Surabaya, Jawa Timur", None),
        ("Data Analyst Intern", "Rekaan Analitika", "Jakarta Pusat, Jakarta Raya", True),
        ("Lead Engineer", "PT Fiktif Besar", "Jakarta Raya", None),
    ]
    assert "Rp" in items[0].text and "per month" in items[0].text
