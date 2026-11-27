import pytest

from magang_radar.normalize import (
    canonical_skill,
    contains_keyword,
    country_from_location,
    detect_skills,
    normalize_company,
    normalize_skills,
    normalize_title,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("PT Contoh Teknologi Indonesia Tbk.", "contoh teknologi"),
        ("Contoh Teknologi", "contoh teknologi"),
        ("PT. Maju-Jaya (Persero)", "maju jaya"),
        ("Scale AI, Inc.", "scale ai"),
        ("", ""),
        (None, ""),
    ],
)
def test_normalize_company(raw, expected):
    assert normalize_company(raw) == expected


def test_normalize_title_drops_brackets_and_punctuation():
    assert normalize_title("[Cooperative Internship 2027] Data Intern (BKK)") == "data intern"
    assert normalize_title("Software Engineer, Intern") == "software engineer intern"


def test_canonical_skill_aliases():
    assert canonical_skill("postgres") == "PostgreSQL"
    assert canonical_skill("PostgreSQL") == "PostgreSQL"
    assert canonical_skill("  Apache Spark ") == "Spark"
    assert canonical_skill("Some Niche Tool") == "Some Niche Tool"


def test_normalize_skills_dedupes_case_insensitively_keeping_order():
    assert normalize_skills(["python", "Postgres", "Python3", "postgresql", "", "dbt"]) == [
        "Python",
        "PostgreSQL",
        "dbt",
    ]


def test_detect_skills_in_text_skips_ambiguous_aliases():
    text = "We use Python, SQL and Apache Airflow on GCP. Let's go! Docker is a plus."
    found = detect_skills(text)
    assert {"Python", "SQL", "Airflow", "GCP", "Docker"} <= set(found)
    assert "Go" not in found


def test_contains_keyword_is_whole_word():
    assert contains_keyword("AI Engineer Intern", "ai")
    assert not contains_keyword("Maintenance Technician", "ai")
    assert contains_keyword("Senior Data Engineer", "data engineer")
    assert not contains_keyword("anything", "  ")


@pytest.mark.parametrize(
    ("location", "expected"),
    [
        ("Surabaya, Jawa Timur", "Indonesia"),
        ("Sidoarjo", "Indonesia"),
        ("Jakarta Pusat, Jakarta Raya (Jarak jauh)", "Indonesia"),
        ("Remote - Indonesia", "Indonesia"),
        ("Bangkok based", "Thailand"),
        ("Subang Jaya, Selangor, Malaysia", "Malaysia"),
        ("New York, NY", "United States"),
        ("Mountain View, California; San Francisco, California", "United States"),
        ("Toronto, Ontario, Canada", "Canada"),
        ("London, UK", "United Kingdom"),
        ("Doha, Qatar ", "Qatar"),
        ("Remote", None),
        ("", None),
        (None, None),
        ("Hybrid", None),
    ],
)
def test_country_from_location(location, expected):
    assert country_from_location(location) == expected
