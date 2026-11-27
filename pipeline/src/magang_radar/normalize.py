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


# ----------------------------------------------------------------------------- country
# Detects the country of a free-text location ("Sidoarjo, Jawa Timur" -> "Indonesia").
# Ported 1:1 to web/src/lib/text.ts (parity cases in tests/fixtures/text_cases.json).

_COUNTRY_NAMES: dict[str, str] = {
    "indonesia": "Indonesia",
    "singapore": "Singapore",
    "malaysia": "Malaysia",
    "thailand": "Thailand",
    "philippines": "Philippines",
    "vietnam": "Vietnam",
    "viet nam": "Vietnam",
    "india": "India",
    "japan": "Japan",
    "china": "China",
    "hong kong": "Hong Kong",
    "taiwan": "Taiwan",
    "south korea": "South Korea",
    "korea": "South Korea",
    "australia": "Australia",
    "new zealand": "New Zealand",
    "united states": "United States",
    "usa": "United States",
    "united kingdom": "United Kingdom",
    "england": "United Kingdom",
    "ireland": "Ireland",
    "germany": "Germany",
    "france": "France",
    "netherlands": "Netherlands",
    "spain": "Spain",
    "poland": "Poland",
    "canada": "Canada",
    "united arab emirates": "United Arab Emirates",
    "qatar": "Qatar",
    "saudi arabia": "Saudi Arabia",
    "brazil": "Brazil",
    "mexico": "Mexico",
}
# Short codes only count as a whole comma-separated segment ("London, UK"), never inside text.
_COUNTRY_CODES: dict[str, str] = {
    "id": "Indonesia",
    "sg": "Singapore",
    "my": "Malaysia",
    "th": "Thailand",
    "ph": "Philippines",
    "us": "United States",
    "u.s.": "United States",
    "uk": "United Kingdom",
    "uae": "United Arab Emirates",
}
_INDONESIA_PLACES = [
    "jakarta", "dki", "jabodetabek", "surabaya", "sidoarjo", "gresik", "mojokerto", "pasuruan",
    "krian", "driyorejo", "waru", "malang", "kediri", "jember", "bandung", "bekasi", "bogor",
    "depok", "tangerang", "karawang", "cikarang", "cirebon", "semarang", "solo", "surakarta",
    "yogyakarta", "jogja", "sleman", "bali", "denpasar", "badung", "kuta", "medan", "palembang",
    "pekanbaru", "batam", "padang", "lampung", "aceh", "makassar", "manado", "balikpapan",
    "samarinda", "pontianak", "banjarmasin", "morowali", "jawa", "java", "sumatera", "sumatra",
    "kalimantan", "sulawesi", "papua", "maluku", "nusa tenggara", "banten", "riau",
]  # fmt: skip
_CITY_COUNTRY: dict[str, str] = {
    **dict.fromkeys(_INDONESIA_PLACES, "Indonesia"),
    **dict.fromkeys(["bangkok", "bkk", "chiang mai"], "Thailand"),
    **dict.fromkeys(
        ["kuala lumpur", "selangor", "subang jaya", "petaling jaya", "penang", "johor"], "Malaysia"
    ),
    **dict.fromkeys(["manila", "taguig", "makati", "pasig", "cebu", "quezon"], "Philippines"),
    **dict.fromkeys(["ho chi minh", "hanoi"], "Vietnam"),
    **dict.fromkeys(
        [
            "bangalore",
            "bengaluru",
            "mumbai",
            "delhi",
            "hyderabad",
            "pune",
            "gurgaon",
            "gurugram",
            "noida",
            "chennai",
        ],
        "India",
    ),
    "tokyo": "Japan",
    **dict.fromkeys(["shanghai", "beijing", "shenzhen"], "China"),
    "seoul": "South Korea",
    **dict.fromkeys(["sydney", "melbourne"], "Australia"),
    "london": "United Kingdom",
    "dublin": "Ireland",
    **dict.fromkeys(["berlin", "munich"], "Germany"),
    "paris": "France",
    "amsterdam": "Netherlands",
    **dict.fromkeys(["toronto", "vancouver", "montreal", "ontario"], "Canada"),
    "doha": "Qatar",
    **dict.fromkeys(["dubai", "abu dhabi"], "United Arab Emirates"),
    **dict.fromkeys(
        [
            "san francisco",
            "new york",
            "seattle",
            "mountain view",
            "palo alto",
            "menlo park",
            "sunnyvale",
            "san jose",
            "los angeles",
            "austin",
            "boston",
            "chicago",
            "denver",
            "atlanta",
            "washington",
        ],
        "United States",
    ),
}
_US_STATE = re.compile(
    r",\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|IL|IN|IA|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|"
    r"NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\b"
)


def country_from_location(location: str | None) -> str | None:
    """Best-effort country of a location string; None when unknown (e.g. plain 'Remote')."""
    if not location or not location.strip():
        return None
    lowered = _strip_accents(location).lower()
    segments = [s.strip(" .") for s in re.split(r"[,;·|()/]|\s-\s", lowered) if s.strip(" .")]
    for seg in reversed(segments):
        if seg in _COUNTRY_NAMES:
            return _COUNTRY_NAMES[seg]
        if seg in _COUNTRY_CODES:
            return _COUNTRY_CODES[seg]
    for name in sorted(_COUNTRY_NAMES, key=len, reverse=True):
        if contains_keyword(lowered, name):
            return _COUNTRY_NAMES[name]
    for place in sorted(_CITY_COUNTRY, key=len, reverse=True):
        if contains_keyword(lowered, place):
            return _CITY_COUNTRY[place]
    if _US_STATE.search(location):
        return "United States"
    return None
