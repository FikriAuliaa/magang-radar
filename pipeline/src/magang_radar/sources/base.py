"""Source interface: Source.fetch() -> list[RawItem], plus shared HTTP and filtering helpers."""

from __future__ import annotations

import html
import logging
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field

import httpx
from bs4 import BeautifulSoup

from ..models import RawItem, SourceKind
from ..normalize import contains_keyword

log = logging.getLogger(__name__)

USER_AGENT = (
    "MagangRadar/0.1 (personal internship aggregator; +https://github.com/FikriAuliaa/magang-radar)"
)
REQUEST_DELAY_S = 0.5  # politeness delay between requests to the same public API


@dataclass
class FetchResult:
    """Items that passed the cheap pre-filter, plus how many were seen in total."""

    items: list[RawItem] = field(default_factory=list)
    fetched: int = 0
    errors: list[str] = field(default_factory=list)


class Source(ABC):
    kind: SourceKind
    name: str

    @abstractmethod
    def fetch(self) -> FetchResult: ...


class TitleFilter:
    """Cheap pre-LLM filter on job titles.

    Keeps a posting only if its title matches one of ``include`` (internship-like
    terms) and none of ``exclude`` (profile.excluded_keywords). Whole-word matching.
    """

    def __init__(self, include: list[str], exclude: list[str]):
        self.include = [p for p in include if p.strip()]
        self.exclude = [p for p in exclude if p.strip()]

    def accepts(self, title: str) -> bool:
        if self.include and not any(contains_keyword(title, p) for p in self.include):
            return False
        return not any(contains_keyword(title, p) for p in self.exclude)


def http_client() -> httpx.Client:
    return httpx.Client(
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        timeout=httpx.Timeout(30.0),
        follow_redirects=True,
    )


def get_json(client: httpx.Client, url: str, retries: int = 2) -> object:
    """GET with a small retry on 429/5xx and a politeness delay after every call."""
    for attempt in range(retries + 1):
        try:
            resp = client.get(url)
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < retries:
                time.sleep(2 ** (attempt + 1))
                continue
            resp.raise_for_status()
            return resp.json()
        except httpx.TransportError:
            if attempt >= retries:
                raise
            time.sleep(2 ** (attempt + 1))
        finally:
            time.sleep(REQUEST_DELAY_S)
    raise RuntimeError("unreachable")


def html_to_text(raw_html: str, *, unescape_first: bool = False) -> str:
    """Convert (possibly entity-escaped) HTML to readable plain text."""
    if unescape_first:
        raw_html = html.unescape(raw_html)
    text = BeautifulSoup(raw_html, "html.parser").get_text("\n")
    text = re.sub(r"[ \t\xa0]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()
