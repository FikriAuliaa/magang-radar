"""Structured extraction of job fields from posting text.

Two implementations share the ``Extractor`` protocol:

* ``LLMExtractor``: Claude Haiku via structured outputs (validated by pydantic),
  hard-capped at ``max_calls`` per run. Results are cached by the caller in
  ``raw_items.payload['_extraction']`` keyed by the item's content_hash, so an
  item is never sent to the LLM twice.
* ``HeuristicExtractor``: no network; uses the structured hints sources provide.
  Powers ``--no-llm`` and tests.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Protocol

import anthropic
from pydantic import BaseModel, Field

from .models import ExtractedJob, RawItem, WorkType
from .normalize import detect_skills, normalize_skills

log = logging.getLogger(__name__)

MODEL = "claude-haiku-5-5"
MAX_INPUT_CHARS = 8000
MAX_OUTPUT_TOKENS = 4000

SYSTEM_PROMPT = """\
You extract structured data from a single job or internship posting.

Rules:
- Use only facts stated in the posting. Never guess or invent. If a field is not \
stated, return null (or "unknown" for work_type, [] for skills).
- title: the role title as written. company: the hiring company, not a job board.
- work_type: "internship" for internships/magang/co-op/trainee programs; otherwise \
the stated employment type.
- is_paid: true only if pay, salary, stipend, or "paid" is mentioned; false only if \
explicitly unpaid; else null.
- deadline: only an explicit application deadline, as YYYY-MM-DD. Resolve relative \
dates using the reference date given.
- skills: concrete technical skills and tools (e.g. Python, SQL, Docker), short \
canonical names, no soft skills, at most 15.
- summary_id: at most 3 sentences in Bahasa Indonesia describing the role and key \
requirements, using only facts from the posting.
- url: an application or posting URL that appears in the text, else null.
"""


SPLIT_PROMPT = """\
You receive the text of one job-alert email. List every distinct job posting it \
advertises. Use only what the email states; never invent companies or locations. \
Ignore ads, tips, navigation and footer links. Return an empty list if it lists no jobs.
"""


class EmailJobStub(BaseModel):
    title: str = Field(description="Job title as written")
    company: str | None = Field(description="Hiring company, null if not stated")
    location: str | None = Field(description="Location as written, null if not stated")
    url: str | None = Field(description="Link to the job if present in the text")
    snippet: str | None = Field(description="Other details stated for this job, e.g. salary")


class EmailJobList(BaseModel):
    jobs: list[EmailJobStub]


INSTAGRAM_RULES = """

This posting is an Instagram post from a job-information account.
- Extract from the caption. Ignore the account's disclaimer, hashtags, and calls to \
follow, like, share or tag.
- One post can list several positions. Return one entry per position; positions share \
the company, location, deadline and application details stated for the post.
- If the post is not a job or internship opening (tips, promotion, event, webinar), \
return an empty list.
- url: the registration link, or "mailto:<address>" when applying is by email. Never use \
the Instagram post link as url.
"""

MAX_IMAGES = 3


class ExtractedJobList(BaseModel):
    jobs: list[ExtractedJob]


def needs_images(jobs: list[ExtractedJob]) -> bool:
    """Caption alone was not enough: no positions, or a position without company/title."""
    return not jobs or any(not j.company or not j.title.strip() for j in jobs)


class ExtractionError(Exception):
    """The posting could not be extracted (recorded in raw_items.error)."""


class BudgetExhausted(Exception):
    """MAX_LLM_CALLS reached; remaining items stay unprocessed for the next run."""


class Extractor(Protocol):
    def extract(self, item: RawItem, today: date) -> ExtractedJob: ...
    def extract_many(self, item: RawItem, today: date) -> list[ExtractedJob]: ...


def truncate(text: str, limit: int = MAX_INPUT_CHARS) -> str:
    return text if len(text) <= limit else text[:limit] + "\n[...truncated]"


@dataclass
class LLMUsage:
    calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    failures: int = 0

    def as_dict(self) -> dict[str, int]:
        return {
            "calls": self.calls,
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
            "failures": self.failures,
        }


@dataclass
class LLMExtractor:
    client: anthropic.Anthropic
    max_calls: int = 150
    model: str = MODEL
    usage: LLMUsage = field(default_factory=LLMUsage)
    # Off: Instagram's robots.txt blocks Anthropic's URL fetcher ("This URL is disallowed by
    # the website's robots.txt file"), and downloading the images ourselves is out of scope.
    # Captions carry the details for the large majority of posts.
    instagram_images: bool = False

    @classmethod
    def from_env(cls, max_calls: int) -> LLMExtractor:
        # The SDK retries 408/409/429/5xx and connection errors with exponential backoff.
        return cls(client=anthropic.Anthropic(max_retries=4, timeout=60.0), max_calls=max_calls)

    def extract(self, item: RawItem, today: date) -> ExtractedJob:
        if self.usage.calls >= self.max_calls:
            raise BudgetExhausted(f"MAX_LLM_CALLS={self.max_calls} reached")
        self.usage.calls += 1
        user = (
            f"Reference date: {today.isoformat()}\n"
            f"Source: {item.source_kind}"
            + (f"\nKnown posting URL: {item.url}" if item.url else "")
            + f"\n\n<posting>\n{truncate(item.text)}\n</posting>"
        )
        try:
            resp = self.client.messages.parse(
                model=self.model,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user}],
                output_format=ExtractedJob,
                output_config={"effort": "low"},
            )
        except anthropic.APIStatusError as exc:
            self.usage.failures += 1
            raise ExtractionError(f"API {exc.status_code}: {exc.message}") from exc
        except anthropic.APIConnectionError as exc:
            self.usage.failures += 1
            raise ExtractionError(f"connection error: {exc}") from exc

        self.usage.input_tokens += resp.usage.input_tokens
        self.usage.output_tokens += resp.usage.output_tokens
        if resp.stop_reason in ("refusal", "max_tokens") or resp.parsed_output is None:
            self.usage.failures += 1
            raise ExtractionError(f"no structured output (stop_reason={resp.stop_reason})")
        return resp.parsed_output

    def _parse_list(self, content: list[dict] | str) -> list[ExtractedJob]:
        if self.usage.calls >= self.max_calls:
            raise BudgetExhausted(f"MAX_LLM_CALLS={self.max_calls} reached")
        self.usage.calls += 1
        try:
            resp = self.client.messages.parse(
                model=self.model,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=SYSTEM_PROMPT + INSTAGRAM_RULES,
                messages=[{"role": "user", "content": content}],
                output_format=ExtractedJobList,
                output_config={"effort": "low"},
            )
        except anthropic.APIStatusError as exc:
            self.usage.failures += 1
            raise ExtractionError(f"API {exc.status_code}: {exc.message}") from exc
        except anthropic.APIConnectionError as exc:
            self.usage.failures += 1
            raise ExtractionError(f"connection error: {exc}") from exc
        self.usage.input_tokens += resp.usage.input_tokens
        self.usage.output_tokens += resp.usage.output_tokens
        if resp.stop_reason in ("refusal", "max_tokens") or resp.parsed_output is None:
            self.usage.failures += 1
            raise ExtractionError(f"no structured output (stop_reason={resp.stop_reason})")
        return list(resp.parsed_output.jobs)

    def extract_many(self, item: RawItem, today: date) -> list[ExtractedJob]:
        """Instagram: extract from the caption; optionally retry with up to 3 images by URL."""
        prompt = f"Reference date: {today.isoformat()}\n\n<post>\n{truncate(item.text)}\n</post>"
        jobs = self._parse_list(prompt)
        images = (item.payload.get("image_urls") or [])[:MAX_IMAGES]
        if self.instagram_images and images and needs_images(jobs):
            content: list[dict] = [
                {"type": "image", "source": {"type": "url", "url": u}} for u in images
            ]
            content.append({"type": "text", "text": prompt + "\n\nThe post's images are attached."})
            try:
                with_images = self._parse_list(content)
            except ExtractionError as exc:
                # Instagram image URLs expire or may refuse fetching; keep the caption result.
                log.warning("image extraction failed, using caption result: %s", exc)
                return jobs
            if len(with_images) >= len(jobs):
                jobs = with_images
        return jobs

    def split_email(self, text: str) -> list[dict]:
        """Split an alert email with an unknown layout into job stubs (counts toward the cap)."""
        if self.usage.calls >= self.max_calls:
            return []
        self.usage.calls += 1
        try:
            resp = self.client.messages.parse(
                model=self.model,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=SPLIT_PROMPT,
                messages=[{"role": "user", "content": truncate(text, 12_000)}],
                output_format=EmailJobList,
                output_config={"effort": "low"},
            )
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as exc:
            self.usage.failures += 1
            log.warning("email split failed: %s", exc)
            return []
        self.usage.input_tokens += resp.usage.input_tokens
        self.usage.output_tokens += resp.usage.output_tokens
        if resp.parsed_output is None:
            self.usage.failures += 1
            return []
        return [j.model_dump() for j in resp.parsed_output.jobs]


_INTERN_RE = re.compile(r"\b(intern(ship)?s?|magang|co-?op|trainee|apprentice(ship)?)\b", re.I)
_PAID_RE = re.compile(r"\b(paid|stipend|salary|allowance|uang saku|gaji)\b|\bRp\.?\s?\d", re.I)


class HeuristicExtractor:
    """Offline extractor from source hints + regex. Deterministic; never raises for valid items."""

    def extract(self, item: RawItem, today: date) -> ExtractedJob:
        title = (
            item.title_hint
            or (item.payload.get("caption") or item.text).strip().splitlines()[0][:200]
        )
        haystack = f"{title}\n{item.payload.get('commitment') or ''}"
        work_type: WorkType = "internship" if _INTERN_RE.search(haystack) else "unknown"
        return ExtractedJob(
            title=title,
            company=item.company_hint,
            location=item.location_hint,
            is_remote=item.remote_hint,
            work_type=work_type,
            is_paid=True if _PAID_RE.search(item.text) else None,
            duration_months=None,
            deadline=item.deadline_hint,
            skills=normalize_skills(detect_skills(item.text)),
            summary_id=None,
            url=item.url,
        )

    def extract_many(self, item: RawItem, today: date) -> list[ExtractedJob]:
        """Offline: one job if the caption looks like an internship post, else none."""
        if not _INTERN_RE.search(item.text):
            return []
        return [self.extract(item, today)]
