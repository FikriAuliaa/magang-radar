# magang-radar pipeline

Python ETL that ingests internship postings, extracts structured fields with an LLM,
deduplicates, scores, and writes to Postgres. See the root README.

```bash
uv sync
uv run python -m magang_radar.main --dry-run
uv run pytest && uv run ruff check .
```
