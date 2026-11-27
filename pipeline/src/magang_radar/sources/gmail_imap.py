"""Gmail IMAP job-alert source.

Reads alert emails (LinkedIn, JobStreet, Glints, Kalibrr...) from one Gmail label
over IMAP with an App Password, then splits each email into one RawItem per job
card. Emails from a known sender whose layout yields no cards are handed to an
optional LLM splitter. Platform websites are never fetched.
"""

from __future__ import annotations

import contextlib
import email
import hashlib
import imaplib
import logging
import re
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from email.message import EmailMessage
from email.policy import default as default_policy
from email.utils import parseaddr, parsedate_to_datetime
from typing import Any

from bs4 import BeautifulSoup, Tag

from ..models import RawItem
from .base import FetchResult, Source, TitleFilter, html_to_text

log = logging.getLogger(__name__)

IMAP_HOST = "imap.gmail.com"
SOURCE_NAME = "gmail-job-alerts"
MAX_CARD_STRINGS = 20
MAX_TITLE_CHARS = 150
MAX_LLM_SPLITS_PER_RUN = 5

# Link texts that are calls to action, never job titles.
_CTA = re.compile(
    r"^(lamar( cepat| sekarang)?|melamar( mudah)?|apply( now)?|easy apply|lihat( semua)?.*|"
    r"tampilkan.*|view( all| job| more)?.*|see (all|more).*|edit frekuensi|berhenti berlangganan|"
    r"unsubscribe|privasi|privacy|hubungi kami|bantuan|help|selengkapnya|more)$",
    re.I,
)
_DOMAIN_LIKE = re.compile(r"^(https?://)?[\w-]+(\.[\w-]+)+(/\S*)?$", re.I)
_SALARY = re.compile(r"(\bRp\.?\s?\d|\bIDR\b|\d{3}[.,]?\d{3}\s*[-\u2013]\s*\d)", re.I)
_WORKPLACE = re.compile(r"\s*\(([^)]*)\)\s*$")
_REMOTE_WORDS = {"jarak jauh", "remote"}
_ONSITE_WORDS = {"di kantor", "on-site", "onsite"}


@dataclass(frozen=True)
class SenderRule:
    platform: str
    job_link: re.Pattern[str]
    layout: str = "lines"
    canonical_url: str | None = None
    addresses: tuple[str, ...] = ()
    domains: tuple[str, ...] = ()

    def matches(self, address: str) -> bool:
        address = address.lower()
        domain = address.rsplit("@", 1)[-1]
        return address in self.addresses or any(
            domain == d or domain.endswith("." + d) for d in self.domains
        )


def load_rules(config: dict[str, Any]) -> list[SenderRule]:
    return [
        SenderRule(
            platform=s["platform"],
            job_link=re.compile(s["job_link"], re.I),
            layout=s.get("layout", "lines"),
            canonical_url=s.get("canonical_url"),
            addresses=tuple(a.lower() for a in s.get("from", [])),
            domains=tuple(d.lower() for d in s.get("from_domains", [])),
        )
        for s in config.get("senders", [])
    ]


@dataclass
class JobCard:
    title: str
    company: str | None
    location: str | None
    remote: bool | None
    url: str
    job_id: str
    lines: list[str]
    html: str


@dataclass
class EmailMeta:
    message_id: str
    subject: str
    sender: str
    date: datetime | None


def _html_body(msg: EmailMessage) -> str:
    part = msg.get_body(preferencelist=("html",))
    return part.get_content() if part else ""


def _text_body(msg: EmailMessage) -> str:
    """Readable text of the email. HTML first: alert emails' plain parts are often stubs."""
    html = _html_body(msg)
    if html:
        return html_to_text(html)
    part = msg.get_body(preferencelist=("plain",))
    return part.get_content() if part else ""


def _card_container(anchor: Tag, link_key: Callable[[str], str]) -> Tag | None:
    """Climb from the title link to the smallest ancestor holding the whole card.

    A real card has >= 3 text lines and links to exactly one job; a container that
    links to several destinations is a footer or a list, not a card.
    """
    own_key = link_key(anchor.get("href", ""))
    node: Tag | None = anchor
    for _ in range(8):
        node = node.parent if node is not None else None
        if node is None or node.name in ("body", "html", "[document]"):
            return None
        strings = list(node.stripped_strings)
        if len(strings) < 3:
            continue
        keys = {link_key(a.get("href", "")) for a in node.find_all("a", href=True)}
        keys.discard("")
        if keys != {own_key} or len(strings) > MAX_CARD_STRINGS:
            return None
        return node
    return None


def _split_dot_layout(rest: list[str]) -> tuple[str | None, str | None, bool | None]:
    if not rest:
        return None, None, None
    company, _, location = rest[0].partition(" · ")
    loc, remote = _workplace(location.strip() or None)
    return company.strip() or None, loc, remote


def _workplace(location: str | None) -> tuple[str | None, bool | None]:
    """Strip a trailing '(Jarak jauh)' / '(Di kantor)' marker and map it to a remote flag."""
    if not location:
        return None, None
    m = _WORKPLACE.search(location)
    if m:
        mode = m.group(1).strip().lower()
        if mode in _REMOTE_WORDS:
            return location[: m.start()].strip() or None, True
        if mode in _ONSITE_WORDS:
            return location[: m.start()].strip() or None, False
        if mode in ("gabungan", "hybrid", "hibrid"):
            return location[: m.start()].strip() or None, None
    return location, True if "remote" in location.lower() else None


def _split_lines_layout(rest: list[str]) -> tuple[str | None, str | None, bool | None]:
    company = rest[0] if rest else None
    location = rest[1] if len(rest) > 1 and not _SALARY.search(rest[1]) else None
    location, remote = _workplace(location)
    return company, location, remote


def parse_cards(html: str, rule: SenderRule) -> list[JobCard]:
    soup = BeautifulSoup(html, "html.parser")

    def link_key(href: str) -> str:
        m = rule.job_link.search(href)
        if not m:
            return href.split("?", 1)[0] if href.startswith("http") else ""
        return f"id:{m.group(1)}" if m.groups() and m.group(1) else href.split("?", 1)[0]

    groups: dict[str, list[Tag]] = defaultdict(list)
    for a in soup.find_all("a", href=rule.job_link):
        groups[link_key(a["href"])].append(a)

    def is_title(t: str) -> bool:
        return (
            bool(t)
            and len(t) <= MAX_TITLE_CHARS
            and not _CTA.match(t)
            and not _DOMAIN_LIKE.match(t)
        )

    cards: list[JobCard] = []
    for _key, anchors in groups.items():
        # Shape 1: a short title link inside a larger card (LinkedIn, Glints, older JobStreet).
        title_links = [
            a
            for a in anchors
            if len(list(a.stripped_strings)) <= 2
            and is_title(a.get_text(" ", strip=True))
            and not a.find("a")
        ]
        # Shape 2: the whole card is one link whose lines start with the title (JobStreet 2026).
        card_links = [
            a
            for a in anchors
            if 3 <= len(list(a.stripped_strings)) <= MAX_CARD_STRINGS
            and is_title(next(a.stripped_strings))
        ]
        if title_links:
            title_a = min(title_links, key=lambda a: len(a.get_text(" ", strip=True)))
            title = title_a.get_text(" ", strip=True)
            card = _card_container(title_a, link_key)
        elif card_links:
            title_a = card = card_links[0]
            title = next(card.stripped_strings)
        else:
            continue
        if card is None:
            continue
        lines = list(card.stripped_strings)
        idx = lines.index(title) if title in lines else 0
        rest = [s for s in lines[idx + 1 :] if not _CTA.match(s)]
        if rule.layout == "dot":
            company, location, remote = _split_dot_layout(rest)
        else:
            company, location, remote = _split_lines_layout(rest)
        if not company or company.startswith("©"):
            continue
        href = title_a["href"]
        m = rule.job_link.search(href)
        stable_id = m.group(1) if m and m.groups() and m.group(1) else None
        url = rule.canonical_url.format(id=stable_id) if stable_id and rule.canonical_url else href
        job_id = (
            stable_id
            or hashlib.sha1(f"{title}|{company}|{location}".lower().encode()).hexdigest()[:16]
        )
        cards.append(
            JobCard(
                title=title,
                company=company,
                location=location,
                remote=remote,
                url=url,
                job_id=job_id,
                lines=[s for s in lines if not _CTA.match(s)],
                html=str(card)[:20_000],
            )
        )
    # Some layouts link the same job twice with different tracking URLs.
    unique: dict[str, JobCard] = {}
    for c in cards:
        unique.setdefault(c.job_id, c)
    return list(unique.values())


def card_to_item(card: JobCard, rule: SenderRule, meta: EmailMeta) -> RawItem:
    # The subject is kept out of `text` so the same job seen in two alert emails hashes the same.
    text = "\n".join([f"Platform: {rule.platform} (job alert email)", "", *card.lines])
    return RawItem(
        source_kind="email",
        source_name=SOURCE_NAME,
        external_id=f"{rule.platform}:{card.job_id}",
        text=text,
        url=card.url,
        title_hint=card.title,
        company_hint=card.company,
        location_hint=card.location,
        remote_hint=card.remote,
        posted_at=meta.date,
        payload={
            "platform": rule.platform,
            "email": {
                "message_id": meta.message_id,
                "subject": meta.subject,
                "sender": meta.sender,
                "date": meta.date.isoformat() if meta.date else None,
            },
            "card_text": "\n".join(card.lines),
            "card_html": card.html,
        },
    )


Splitter = Callable[[str], list[dict[str, Any]]]


def parse_email(
    raw: bytes, rules: list[SenderRule], splitter: Splitter | None = None
) -> tuple[str | None, list[RawItem]]:
    """Return (platform or None if sender unknown, items)."""
    msg = email.message_from_bytes(raw, policy=default_policy)
    assert isinstance(msg, EmailMessage)
    sender = parseaddr(str(msg.get("From", "")))[1].lower()
    rule = next((r for r in rules if r.matches(sender)), None)
    if rule is None:
        return None, []
    try:
        sent = parsedate_to_datetime(str(msg["Date"])) if msg["Date"] else None
    except (TypeError, ValueError):
        sent = None
    meta = EmailMeta(
        message_id=str(msg.get("Message-ID", "")).strip(),
        subject=str(msg.get("Subject", "")).strip(),
        sender=sender,
        date=sent,
    )
    cards = parse_cards(_html_body(msg), rule)
    if cards:
        return rule.platform, [card_to_item(c, rule, meta) for c in cards]
    if splitter is None:
        return rule.platform, []

    # Layout not recognised: let the LLM split the email into jobs.
    items = []
    for stub in splitter(_text_body(msg)[:12_000]):
        card = JobCard(
            title=stub["title"],
            company=stub.get("company"),
            location=stub.get("location"),
            remote=None,
            url=stub.get("url") or "",
            job_id=hashlib.sha1(
                f"{stub['title']}|{stub.get('company')}|{stub.get('location')}".lower().encode()
            ).hexdigest()[:16],
            lines=[
                s
                for s in [
                    stub["title"],
                    stub.get("company"),
                    stub.get("location"),
                    stub.get("snippet"),
                ]
                if s
            ],
            html="",
        )
        if card.company:
            items.append(card_to_item(card, rule, meta))
    return rule.platform, items


def since_date(last_success: datetime | None, fallback_days: int = 3) -> date:
    """IMAP SINCE has day granularity; go one day back so nothing at the edge is missed."""
    if last_success is None:
        return (datetime.now(UTC) - timedelta(days=fallback_days)).date()
    return (last_success - timedelta(days=1)).date()


class GmailSource(Source):
    kind = "email"

    def __init__(
        self,
        address: str,
        app_password: str,
        label: str,
        rules: list[SenderRule],
        title_filter: TitleFilter,
        since: date,
        splitter: Splitter | None = None,
        name: str = SOURCE_NAME,
    ):
        self.name = name
        self.address = address
        self.app_password = app_password.replace(" ", "")
        self.label = label
        self.rules = rules
        self.title_filter = title_filter
        self.since = since
        self.splitter = splitter

    def fetch(self) -> FetchResult:
        result = FetchResult()
        imap = imaplib.IMAP4_SSL(IMAP_HOST)
        try:
            imap.login(self.address, self.app_password)
            typ, _ = imap.select(f'"{self.label}"', readonly=True)
            if typ != "OK":
                raise RuntimeError(f"Gmail label {self.label!r} not found")
            typ, data = imap.search(None, f"(SINCE {self.since.strftime('%d-%b-%Y')})")
            ids = data[0].split() if typ == "OK" and data and data[0] else []
            log.info("gmail: %d emails in %r since %s", len(ids), self.label, self.since)
            emails = unknown = splits = 0

            def limited_splitter(text: str) -> list[dict[str, Any]]:
                nonlocal splits
                if self.splitter is None or splits >= MAX_LLM_SPLITS_PER_RUN:
                    return []
                splits += 1
                return self.splitter(text)

            for msg_id in ids:
                typ, msg_data = imap.fetch(msg_id, "(BODY.PEEK[])")
                if typ != "OK" or not msg_data or not isinstance(msg_data[0], tuple):
                    continue
                emails += 1
                try:
                    platform, items = parse_email(
                        msg_data[0][1], self.rules, limited_splitter if self.splitter else None
                    )
                except Exception as exc:  # one malformed email must not sink the source
                    result.errors.append(f"email {msg_id.decode()}: {exc}")
                    continue
                if platform is None:
                    unknown += 1
                    continue
                result.fetched += len(items)
                result.items.extend(
                    i for i in items if self.title_filter.accepts(i.title_hint or "")
                )
            log.info(
                "gmail: %d emails (%d unknown senders), %d jobs, %d kept",
                emails, unknown, result.fetched, len(result.items),
            )  # fmt: skip
        finally:
            with contextlib.suppress(Exception):
                imap.logout()
        return result
