# MagangRadar

Personal internship-job aggregator: a daily Python pipeline (ingest → LLM extract → dedup →
score → data quality → push) feeding a Next.js PWA through Postgres.

> Work in progress. The full portfolio README arrives in phase 7.

## Repo layout

| Path | What |
|---|---|
| `pipeline/` | Python 3.12 ETL (uv, psycopg, pydantic, Anthropic) |
| `web/` | Next.js App Router + Drizzle (schema source of truth), Tailwind, shadcn/ui |
| `.github/workflows/` | `ci.yml` (lint + test), `pipeline.yml` (daily cron, phase 6) |

## Local development

```bash
# pipeline
cd pipeline && uv sync && uv run pytest && uv run ruff check .

# web
cd web && npm install && npm run dev
```

Copy `.env.example` to `.env` in each folder and fill in values. Never commit `.env`.
