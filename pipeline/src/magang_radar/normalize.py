"""Company, title, and skill normalization."""

from __future__ import annotations

import re
import unicodedata

# Legal-entity and filler tokens stripped from company names before comparison.
_COMPANY_STOPWORDS = {
    "pt",
    "tbk",
    "cv",
    "indonesia",
    "inc",
    "ltd",
    "llc",
    "co",
    "corp",
    "corporation",
    "company",
    "limited",
    "pte",
    "persero",
    "group",
}

# alias (lowercase) -> canonical name. Keep canonical names stable: they are stored in jobs.skills.
_SKILL_ALIASES: dict[str, str] = {
    "python": "Python",
    "python3": "Python",
    "sql": "SQL",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "psql": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "mongo": "MongoDB",
    "redis": "Redis",
    "bigquery": "BigQuery",
    "google bigquery": "BigQuery",
    "snowflake": "Snowflake",
    "redshift": "Redshift",
    "spark": "Spark",
    "apache spark": "Spark",
    "pyspark": "Spark",
    "kafka": "Kafka",
    "apache kafka": "Kafka",
    "airflow": "Airflow",
    "apache airflow": "Airflow",
    "dbt": "dbt",
    "etl": "ETL",
    "elt": "ETL",
    "etl/elt": "ETL",
    "data pipeline": "ETL",
    "data pipelines": "ETL",
    "data engineering": "Data Engineering",
    "data warehouse": "Data Warehousing",
    "data warehousing": "Data Warehousing",
    "machine learning": "Machine Learning",
    "ml": "Machine Learning",
    "deep learning": "Deep Learning",
    "llm": "LLM",
    "llms": "LLM",
    "large language models": "LLM",
    "generative ai": "LLM",
    "genai": "LLM",
    "nlp": "NLP",
    "natural language processing": "NLP",
    "computer vision": "Computer Vision",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "scikit-learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "pandas": "pandas",
    "numpy": "NumPy",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "ci cd": "CI/CD",
    "github actions": "CI/CD",
    "aws": "AWS",
    "amazon web services": "AWS",
    "gcp": "GCP",
    "google cloud": "GCP",
    "google cloud platform": "GCP",
    "azure": "Azure",
    "terraform": "Terraform",
    "linux": "Linux",
    "git": "Git",
    "javascript": "JavaScript",
    "js": "JavaScript",
    "typescript": "TypeScript",
    "ts": "TypeScript",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "react": "React",
    "reactjs": "React",
    "react.js": "React",
    "next": "Next.js",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "laravel": "Laravel",
    "php": "PHP",
    "go": "Go",
    "golang": "Go",
    "java": "Java",
    "scala": "Scala",
    "rust": "Rust",
    "c++": "C++",
    "excel": "Excel",
    "google sheets": "Google Sheets",
    "tableau": "Tableau",
    "power bi": "Power BI",
    "powerbi": "Power BI",
    "looker": "Looker",
    "statistics": "Statistics",
    "automation": "Automation",
    "rpa": "Automation",
    "n8n": "n8n",
    "zapier": "Zapier",
    "rest api": "REST API",
    "api": "REST API",
    "graphql": "GraphQL",
}

# Aliases too ambiguous to detect in free text (only accepted as explicit skill-list items).
_AMBIGUOUS_IN_TEXT = {"go", "ml", "js", "ts", "next", "node", "api", "git"}


def _strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def normalize_company(name: str | None) -> str:
    """'PT Contoh Teknologi Indonesia Tbk.' -> 'contoh teknologi'."""
    if not name:
        return ""
    s = _strip_accents(name).lower()
    s = re.sub(r"[^\w\s]", " ", s)
    tokens = [t for t in s.split() if t not in _COMPANY_STOPWORDS]
    return " ".join(tokens)


def normalize_title(title: str) -> str:
    """Lowercase, drop bracketed noise and punctuation.

    '[2027] Data Intern (BKK)' -> 'data intern'
    """
    s = _strip_accents(title).lower()
    s = re.sub(r"\[[^\]]*\]|\([^)]*\)", " ", s)
    s = re.sub(r"[^\w\s+#/]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def canonical_skill(skill: str) -> str:
    key = re.sub(r"\s+", " ", skill.strip().lower())
    return _SKILL_ALIASES.get(key, skill.strip())


def normalize_skills(skills: list[str]) -> list[str]:
    """Map aliases to canonical names and de-duplicate (case-insensitive), keeping order."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in skills:
        if not raw or not raw.strip():
            continue
        canon = canonical_skill(raw)
        if canon.lower() not in seen:
            seen.add(canon.lower())
            out.append(canon)
    return out


def detect_skills(text: str) -> list[str]:
    """Dictionary-based skill detection in free text (used by the --no-llm extractor)."""
    lowered = text.lower()
    found: list[str] = []
    for alias in sorted(_SKILL_ALIASES, key=len, reverse=True):
        if alias in _AMBIGUOUS_IN_TEXT:
            continue
        if re.search(rf"(?<![\w+#]){re.escape(alias)}(?![\w+#])", lowered):
            found.append(_SKILL_ALIASES[alias])
    return normalize_skills(found)


def contains_keyword(text: str, keyword: str) -> bool:
    """Whole-word, case-insensitive match (so 'ai' does not match 'maintain')."""
    kw = keyword.strip().lower()
    if not kw:
        return False
    return re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", text.lower()) is not None
