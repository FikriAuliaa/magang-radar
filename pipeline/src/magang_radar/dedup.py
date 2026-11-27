"""Cross-source duplicate detection.

Two postings are the same job when their normalized company matches exactly and their
normalized titles have rapidfuzz token_set_ratio >= 90 AND token_sort_ratio >= 80, within
a 30-day window. token_set_ratio alone scores any title that is a token subset of another
as 100 ("Sales Intern" vs "B2B Sales Insights Intern"); the token_sort_ratio floor stops
those merges while still joining reordered titles ("Intern - Data Engineering").
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from rapidfuzz import fuzz

from .normalize import normalize_company, normalize_title

TITLE_SIMILARITY_THRESHOLD = 90
TITLE_SORT_THRESHOLD = 80
WINDOW_DAYS = 30


def make_dedup_key(company: str | None, title: str) -> str:
    return f"{normalize_company(company)}|{normalize_title(title)}"


@dataclass(frozen=True)
class Candidate:
    job_id: str
    company_norm: str
    title: str


def title_similarity(a: str, b: str) -> float:
    return fuzz.token_set_ratio(normalize_title(a), normalize_title(b))


def find_duplicate(
    company: str | None, title: str, candidates: Iterable[Candidate]
) -> Candidate | None:
    """Return the most similar existing job, or None.

    Postings without a company are never fuzzy-merged: an empty company_norm would
    otherwise collapse unrelated 'Data Intern' roles into one.
    """
    company_norm = normalize_company(company)
    if not company_norm:
        return None
    title_norm = normalize_title(title)
    best: tuple[float, float, Candidate] | None = None
    for cand in candidates:
        if cand.company_norm != company_norm:
            continue
        sim = title_similarity(title, cand.title)
        if sim < TITLE_SIMILARITY_THRESHOLD:
            continue
        if fuzz.token_sort_ratio(title_norm, normalize_title(cand.title)) < TITLE_SORT_THRESHOLD:
            continue
        # token_set_ratio scores subsets as 100; break ties by plain edit-distance ratio.
        tie = fuzz.ratio(title_norm, normalize_title(cand.title))
        if best is None or (sim, tie) > (best[0], best[1]):
            best = (sim, tie, cand)
    return best[2] if best else None
