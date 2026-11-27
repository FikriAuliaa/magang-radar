"""Lever public postings source.

API: GET https://api.lever.co/v0/postings/{site}?mode=json
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from ..models import RawItem
from .base import FetchResult, Source, TitleFilter, get_json, html_to_text, http_client

log = logging.getLogger(__name__)

API = "https://api.lever.co/v0/postings/{site}?mode=json"


def parse_posting(p: dict[str, Any], company: str, source_name: str = "lever") -> RawItem:
    title = p.get("text") or ""
    cats = p.get("categories") or {}
    location = cats.get("location") or ", ".join(cats.get("allLocations") or []) or None
    workplace = (p.get("workplaceType") or "").lower()
    lists = "\n\n".join(
        f"{lst.get('text', '')}\n{html_to_text(lst.get('content') or '')}"
        for lst in p.get("lists") or []
    )
    body = "\n\n".join(
        s
        for s in [
            p.get("openingPlain") or "",
            p.get("descriptionBodyPlain") or p.get("descriptionPlain") or "",
            lists,
            p.get("additionalPlain") or "",
        ]
        if s.strip()
    )
    header = [
        f"Title: {title}",
        f"Company: {company}",
        f"Location: {location}" if location else "",
        f"Workplace: {workplace}" if workplace else "",
        f"Commitment: {cats.get('commitment')}" if cats.get("commitment") else "",
        f"Team: {cats.get('team')}" if cats.get("team") else "",
    ]
    text = "\n".join(h for h in header if h) + "\n\n" + body
    created_ms = p.get("createdAt")
    posted_at = datetime.fromtimestamp(created_ms / 1000, tz=UTC) if created_ms else None
    remote: bool | None = None
    if workplace == "remote":
        remote = True
    elif workplace in ("onsite", "on-site"):
        remote = False
    return RawItem(
        source_kind="lever",
        source_name=source_name,
        external_id=f"lever:{p.get('id')}",
        text=text.strip(),
        url=p.get("hostedUrl"),
        title_hint=title,
        company_hint=company,
        location_hint=location,
        remote_hint=remote,
        posted_at=posted_at,
        payload={
            "api": "lever",
            "id": p.get("id"),
            "title": title,
            "company": company,
            "location": location,
            "commitment": cats.get("commitment"),
            "workplace": workplace or None,
            "url": p.get("hostedUrl"),
            "created_at": created_ms,
            "text": text.strip(),
        },
    )


def parse_postings(
    data: list[dict[str, Any]], company: str, title_filter: TitleFilter, source_name: str = "lever"
) -> FetchResult:
    result = FetchResult(fetched=len(data))
    for p in data:
        if title_filter.accepts(p.get("text") or ""):
            result.items.append(parse_posting(p, company, source_name))
    return result


class LeverSource(Source):
    kind = "lever"

    def __init__(self, sites: list[dict[str, str]], title_filter: TitleFilter, name: str = "lever"):
        self.name = name
        self.sites = sites
        self.title_filter = title_filter

    def fetch(self) -> FetchResult:
        total = FetchResult()
        with http_client() as client:
            for site in self.sites:
                slug, company = site["site"], site.get("company") or site["site"]
                try:
                    data = get_json(client, API.format(site=slug))
                    if not isinstance(data, list):
                        raise ValueError(f"unexpected response type {type(data).__name__}")
                    res = parse_postings(data, company, self.title_filter, self.name)
                except Exception as exc:
                    log.warning("lever site %s failed: %s", slug, exc)
                    total.errors.append(f"{slug}: {exc}")
                    continue
                log.info("lever %s: %d fetched, %d kept", slug, res.fetched, len(res.items))
                total.fetched += res.fetched
                total.items.extend(res.items)
        return total
