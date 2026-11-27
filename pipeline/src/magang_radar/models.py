"""Pydantic models shared across pipeline stages."""

from __future__ import annotations

import hashlib
import re
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, computed_field

WorkType = Literal["internship", "fulltime", "parttime", "contract", "unknown"]
SourceKind = Literal["email", "greenhouse", "lever", "manual", "instagram"]


def _norm_for_hash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


class RawItem(BaseModel):
    """One posting as fetched from a source, before any LLM work.

    The ``*_hint`` fields hold structured data the source already gives us; the
    heuristic extractor (``--no-llm``) relies on them, the LLM treats them as context.
    """

    source_kind: SourceKind
    source_name: str
    external_id: str | None = None
    text: str
    url: str | None = None
    title_hint: str | None = None
    company_hint: str | None = None
    location_hint: str | None = None
    remote_hint: bool | None = None
    deadline_hint: date | None = None
    posted_at: datetime | None = None
    payload: dict[str, Any] = Field(default_factory=dict)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def content_hash(self) -> str:
        """sha256 over source identity + normalized content (idempotency key)."""
        basis = "|".join(
            [
                self.source_name,
                self.external_id or "",
                _norm_for_hash(self.title_hint or ""),
                _norm_for_hash(self.text),
            ]
        )
        return hashlib.sha256(basis.encode()).hexdigest()


class ExtractedJob(BaseModel):
    """Structured fields extracted from one posting. Unknown fields stay null."""

    title: str = Field(description="Job title exactly as written in the posting")
    company: str | None = Field(description="Hiring company name, null if not stated")
    location: str | None = Field(description="City/country as written, null if not stated")
    is_remote: bool | None = Field(description="true if remote work is allowed, null if unclear")
    work_type: WorkType = Field(description="Employment type; 'unknown' if not stated")
    is_paid: bool | None = Field(description="true if paid/stipend mentioned, null if not stated")
    duration_months: int | None = Field(description="Internship duration in months, if stated")
    deadline: date | None = Field(description="Application deadline (YYYY-MM-DD), if stated")
    skills: list[str] = Field(description="Technical skills/tools required or preferred")
    summary_id: str | None = Field(
        description="Summary in Bahasa Indonesia, at most 3 sentences, only facts from the posting"
    )
    url: str | None = Field(description="Application or posting URL, if present in the text")


class Profile(BaseModel):
    skills: list[str]
    keywords: list[str]
    excluded_keywords: list[str]
    locations: list[str]
    weights: dict[str, float]


class ScoreInput(BaseModel):
    """The subset of job fields that scoring reads (mirrored in web/src/lib/score.ts)."""

    title: str
    location: str | None = None
    is_remote: bool | None = None
    work_type: WorkType = "unknown"
    is_paid: bool | None = None
    deadline: date | None = None
    skills: list[str] = Field(default_factory=list)
    posted_at: datetime | None = None
    first_seen_at: datetime | None = None
