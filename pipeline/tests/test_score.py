from datetime import date, datetime

import pytest

from magang_radar.models import Profile, ScoreInput
from magang_radar.score import score_job

from .conftest import load_fixture

FIX = load_fixture("score_cases.json")
PROFILE = Profile(**FIX["profile"])


def _dt(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


@pytest.mark.parametrize("case", FIX["cases"], ids=[c["name"] for c in FIX["cases"]])
def test_shared_score_cases(case):
    score, breakdown = score_job(
        ScoreInput(**case["job"]), PROFILE, _dt(case.get("now", FIX["now"]))
    )
    assert score == pytest.approx(case["expected_score"], abs=0.005)
    assert breakdown["total"] == score
    if "expected_matched_skills" in case:
        assert breakdown["components"]["skills"]["matched"] == case["expected_matched_skills"]


def test_breakdown_shape_is_explainable():
    _, b = score_job(
        ScoreInput(title="Data Intern", work_type="internship", deadline=date(2026, 12, 1)),
        PROFILE,
        _dt(FIX["now"]),
    )
    assert set(b["components"]) == {
        "skills",
        "title_keywords",
        "internship",
        "location",
        "paid",
        "freshness",
        "deadline",
    }
    assert all({"points", "max"} <= set(c) for c in b["components"].values())
    assert b["penalties"] == {"expired": False, "excluded_keywords": [], "excluded_points": 0}


def test_custom_weights_override_defaults():
    profile = PROFILE.model_copy(update={"weights": {**PROFILE.weights, "internship": 50}})
    score, _ = score_job(ScoreInput(title="x", work_type="internship"), profile, _dt(FIX["now"]))
    assert score == 50
