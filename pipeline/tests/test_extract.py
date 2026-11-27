from datetime import date
from types import SimpleNamespace

import anthropic
import httpx
import pytest

from magang_radar.extract import (
    MAX_INPUT_CHARS,
    BudgetExhausted,
    ExtractionError,
    HeuristicExtractor,
    LLMExtractor,
    truncate,
)
from magang_radar.models import ExtractedJob, RawItem

TODAY = date(2026, 11, 27)

ITEM = RawItem(
    source_kind="greenhouse",
    source_name="greenhouse",
    external_id="greenhouse:1",
    text="Title: Data Intern\nWe use Python and SQL. Paid internship.",
    url="https://example.test/jobs/1",
    title_hint="Data Intern",
    company_hint="Contoh Data",
    location_hint="Surabaya",
)

GOOD = ExtractedJob(
    title="Data Intern",
    company="Contoh Data",
    location="Surabaya",
    is_remote=None,
    work_type="internship",
    is_paid=True,
    duration_months=None,
    deadline=None,
    skills=["Python", "SQL"],
    summary_id="Magang data.",
    url=None,
)


class FakeMessages:
    def __init__(self, outcome):
        self.outcome = outcome
        self.calls: list[dict] = []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self.outcome


def fake_client(outcome):
    return SimpleNamespace(messages=FakeMessages(outcome))


def response(parsed=GOOD, stop_reason="end_turn"):
    return SimpleNamespace(
        parsed_output=parsed,
        stop_reason=stop_reason,
        usage=SimpleNamespace(input_tokens=1200, output_tokens=300),
    )


def test_llm_extractor_happy_path_records_usage_and_request_shape():
    client = fake_client(response())
    ex = LLMExtractor(client=client, max_calls=5)  # type: ignore[arg-type]
    assert ex.extract(ITEM, TODAY) == GOOD
    assert ex.usage.as_dict() == {
        "calls": 1,
        "input_tokens": 1200,
        "output_tokens": 300,
        "failures": 0,
    }
    call = client.messages.calls[0]
    assert call["model"] == "claude-haiku-5-5"
    assert call["output_format"] is ExtractedJob
    assert call["output_config"] == {"effort": "low"}
    assert "Reference date: 2026-11-27" in call["messages"][0]["content"]


def test_llm_extractor_enforces_budget():
    ex = LLMExtractor(client=fake_client(response()), max_calls=1)  # type: ignore[arg-type]
    ex.extract(ITEM, TODAY)
    with pytest.raises(BudgetExhausted):
        ex.extract(ITEM, TODAY)


@pytest.mark.parametrize("stop_reason", ["refusal", "max_tokens"])
def test_llm_extractor_rejects_unusable_responses(stop_reason):
    ex = LLMExtractor(client=fake_client(response(stop_reason=stop_reason)))  # type: ignore[arg-type]
    with pytest.raises(ExtractionError):
        ex.extract(ITEM, TODAY)
    assert ex.usage.failures == 1


def test_llm_extractor_wraps_api_errors():
    req = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    err = anthropic.BadRequestError("bad", response=httpx.Response(400, request=req), body=None)
    ex = LLMExtractor(client=fake_client(err))  # type: ignore[arg-type]
    with pytest.raises(ExtractionError, match="API 400"):
        ex.extract(ITEM, TODAY)


def test_truncate():
    assert truncate("abc") == "abc"
    long = "x" * (MAX_INPUT_CHARS + 50)
    out = truncate(long)
    assert out.startswith("x" * MAX_INPUT_CHARS) and out.endswith("[...truncated]")


def test_heuristic_extractor_uses_hints():
    job = HeuristicExtractor().extract(ITEM, TODAY)
    assert job.title == "Data Intern"
    assert job.company == "Contoh Data"
    assert job.work_type == "internship"
    assert job.is_paid is True
    assert {"Python", "SQL"} <= set(job.skills)
    assert job.url == ITEM.url


def test_split_email_returns_stubs_and_counts_budget():
    from magang_radar.extract import EmailJobList, EmailJobStub

    stubs = EmailJobList(
        jobs=[EmailJobStub(title="Data Intern", company="X", location=None, url=None, snippet=None)]
    )
    ex = LLMExtractor(client=fake_client(response(parsed=stubs)), max_calls=1)  # type: ignore[arg-type]
    assert ex.split_email("email text") == [
        {"title": "Data Intern", "company": "X", "location": None, "url": None, "snippet": None}
    ]
    assert ex.split_email("again") == []  # budget exhausted -> no call
    assert ex.usage.calls == 1
