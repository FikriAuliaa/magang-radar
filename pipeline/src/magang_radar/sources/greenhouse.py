"""Greenhouse public job board source.

API: GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Any

from ..models import RawItem
from .base import FetchResult, Source, TitleFilter, get_json, html_to_text, http_client

log = logging.getLogger(__name__)

API = "https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true"


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def _parse_date(value: str | None) -> date | None:
    dt = _parse_dt(value)
    if dt:
        return dt.date()
    try:
        return date.fromisoformat(value) if value else None
    except ValueError:
        return None


def parse_job(job: dict[str, Any], company: str, source_name: str = "greenhouse") -> RawItem:
    title = job.get("title") or ""
    location = (job.get("location") or {}).get("name")
    body = html_to_text(job.get("content") or "", unescape_first=True)
    departments = ", ".join(d.get("name", "") for d in job.get("departments") or [])
    offices = "; ".join(o.get("location") or o.get("name") or "" for o in job.get("offices") or [])
    text = "\n".join(
        part
        for part in [
            f"Title: {title}",
            f"Company: {company}",
            f"Location: {location}" if location else "",
            f"Offices: {offices}" if offices else "",
            f"Department: {departments}" if departments else "",
            "",
            body,
        ]
        if part is not None
    ).strip()
    return RawItem(
        source_kind="greenhouse",
        source_name=source_name,
        external_id=f"greenhouse:{job.get('id')}",
        text=text,
        url=job.get("absolute_url"),
        title_hint=title,
        company_hint=company,
        location_hint=location,
        remote_hint=True if location and "remote" in location.lower() else None,
        deadline_hint=_parse_date(job.get("application_deadline")),
        posted_at=_parse_dt(job.get("first_published")) or _parse_dt(job.get("updated_at")),
        payload={
            "api": "greenhouse",
            "id": job.get("id"),
            "title": title,
            "company": company,
            "location": location,
            "url": job.get("absolute_url"),
            "first_published": job.get("first_published"),
            "updated_at": job.get("updated_at"),
            "text": text,
        },
    )


def parse_board(
    data: dict[str, Any], company: str, title_filter: TitleFilter, source_name: str = "greenhouse"
) -> FetchResult:
    jobs = data.get("jobs") or []
    result = FetchResult(fetched=len(jobs))
    for job in jobs:
        if title_filter.accepts(job.get("title") or ""):
            result.items.append(parse_job(job, company, source_name))
    return result


class GreenhouseSource(Source):
    kind = "greenhouse"

    def __init__(
        self, boards: list[dict[str, str]], title_filter: TitleFilter, name: str = "greenhouse"
    ):
        self.name = name
        self.boards = boards
        self.title_filter = title_filter

    def fetch(self) -> FetchResult:
        total = FetchResult()
        with http_client() as client:
            for board in self.boards:
                token, company = board["token"], board.get("company") or board["token"]
                try:
                    data = get_json(client, API.format(token=token))
                    res = parse_board(data, company, self.title_filter, self.name)  # type: ignore[arg-type]
                except Exception as exc:  # one bad board must not sink the source
                    log.warning("greenhouse board %s failed: %s", token, exc)
                    total.errors.append(f"{token}: {exc}")
                    continue
                log.info("greenhouse %s: %d fetched, %d kept", token, res.fetched, len(res.items))
                total.fetched += res.fetched
                total.items.extend(res.items)
        return total
