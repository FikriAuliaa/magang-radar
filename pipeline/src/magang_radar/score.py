"""Profile-based job scoring (0-100).

This logic is ported 1:1 to web/src/lib/score.ts. Both implementations are tested
against tests/fixtures/score_cases.json; change them together.

Components (max points come from profile.weights):
  skills          weight * min(1, matched_skills / 3)
  title_keywords  full points if any profile keyword appears in the title (whole word)
  internship      full points if work_type == 'internship'
  location        full points if remote, or location contains a profile location
  paid            full points if is_paid is true
  freshness       full points if posted (or first seen) within 3 days
  deadline        full points if a deadline is stated and not yet passed
Penalties:
  deadline passed            -> total 0
  excluded keyword in title  -> minus weights.excluded_penalty (floored at 0)
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from .models import Profile, ScoreInput
from .normalize import canonical_skill, contains_keyword

WIB = ZoneInfo("Asia/Jakarta")

DEFAULT_WEIGHTS: dict[str, float] = {
    "skills": 40,
    "title_keywords": 20,
    "internship": 15,
    "location": 10,
    "paid": 5,
    "freshness": 5,
    "deadline": 5,
    "excluded_penalty": 30,
}

SKILLS_FOR_FULL_POINTS = 3
FRESH_DAYS = 3


def _r2(x: float) -> float:
    return round(x, 2)


def score_job(job: ScoreInput, profile: Profile, now: datetime) -> tuple[float, dict[str, Any]]:
    """Return (score, breakdown). ``now`` must be timezone-aware."""
    w = {**DEFAULT_WEIGHTS, **profile.weights}
    today: date = now.astimezone(WIB).date()

    profile_skills = {canonical_skill(s).lower() for s in profile.skills}
    matched = [s for s in job.skills if canonical_skill(s).lower() in profile_skills]
    skill_ratio = min(1.0, len(matched) / SKILLS_FOR_FULL_POINTS)

    kw_hits = [k for k in profile.keywords if contains_keyword(job.title, k)]

    loc_text = (job.location or "").lower()
    loc_hit = bool(job.is_remote) or any(
        loc.lower() in loc_text for loc in profile.locations if loc.strip()
    )

    seen = job.posted_at or job.first_seen_at
    fresh = seen is not None and (now - seen) <= timedelta(days=FRESH_DAYS)

    deadline_ok = job.deadline is not None and job.deadline >= today
    expired = job.deadline is not None and job.deadline < today

    components = {
        "skills": {
            "points": _r2(w["skills"] * skill_ratio),
            "max": w["skills"],
            "matched": matched,
        },
        "title_keywords": {
            "points": _r2(w["title_keywords"] if kw_hits else 0),
            "max": w["title_keywords"],
            "matched": kw_hits,
        },
        "internship": {
            "points": _r2(w["internship"] if job.work_type == "internship" else 0),
            "max": w["internship"],
        },
        "location": {"points": _r2(w["location"] if loc_hit else 0), "max": w["location"]},
        "paid": {"points": _r2(w["paid"] if job.is_paid else 0), "max": w["paid"]},
        "freshness": {"points": _r2(w["freshness"] if fresh else 0), "max": w["freshness"]},
        "deadline": {"points": _r2(w["deadline"] if deadline_ok else 0), "max": w["deadline"]},
    }
    subtotal = sum(c["points"] for c in components.values())

    excluded_hits = [k for k in profile.excluded_keywords if contains_keyword(job.title, k)]
    penalty = w["excluded_penalty"] if excluded_hits else 0
    total = 0.0 if expired else max(0.0, subtotal - penalty)
    total = _r2(min(100.0, total))

    breakdown = {
        "components": components,
        "penalties": {
            "expired": expired,
            "excluded_keywords": excluded_hits,
            "excluded_points": _r2(penalty),
        },
        "subtotal": _r2(subtotal),
        "total": total,
    }
    return total, breakdown
