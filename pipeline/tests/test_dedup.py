import pytest

from magang_radar.dedup import Candidate, find_duplicate, make_dedup_key, title_similarity


def test_dedup_key_uses_normalized_company_and_title():
    assert make_dedup_key("PT Contoh Data Indonesia", "Data Engineer Intern (Remote)") == (
        "contoh data|data engineer intern"
    )


def test_similar_titles_same_company_match():
    cands = [Candidate("j1", "contoh data", "Data Engineering Intern")]
    assert find_duplicate("PT Contoh Data", "Intern - Data Engineering", cands) == cands[0]


def test_different_company_never_matches():
    cands = [Candidate("j1", "lain", "Data Engineering Intern")]
    assert find_duplicate("Contoh Data", "Data Engineering Intern", cands) is None


def test_dissimilar_titles_do_not_match():
    cands = [Candidate("j1", "contoh data", "Data Engineering Intern")]
    assert title_similarity("Data Engineering Intern", "Marketing Intern") < 90
    assert find_duplicate("Contoh Data", "Marketing Intern", cands) is None


def test_missing_company_is_never_fuzzy_merged():
    cands = [Candidate("j1", "", "Data Intern")]
    assert find_duplicate(None, "Data Intern", cands) is None


def test_best_candidate_wins():
    cands = [
        Candidate("j1", "acme", "Software Engineer Intern Backend"),
        Candidate("j2", "acme", "Software Engineer Intern"),
    ]
    assert find_duplicate("Acme", "Software Engineer, Intern", cands).job_id == "j2"


def test_token_set_ratio_treats_title_subsets_as_identical():
    # Why the extra token_sort floor exists: subsets score 100 on token_set_ratio alone.
    assert title_similarity("Data Intern", "Data Engineering Intern") == 100


@pytest.mark.parametrize(
    ("existing", "incoming"),
    [
        ("Sales Intern", "B2B Sales Insights Intern"),
        ("Data Analyst, Intern", "Financial Data Analyst Intern, Technical Operations"),
        ("Software Engineer, Internship", "Forward Deployed Software Engineer, Internship"),
    ],
)
def test_subset_titles_are_not_merged(existing, incoming):
    assert find_duplicate("Acme", incoming, [Candidate("j1", "acme", existing)]) is None


def test_reordered_and_lightly_edited_titles_still_merge():
    cands = [Candidate("j1", "acme", "Data Engineering Intern")]
    assert find_duplicate("Acme", "Intern - Data Engineering", cands) == cands[0]
    assert find_duplicate("Acme", "Data Engineering Intern (Remote)", cands) == cands[0]
