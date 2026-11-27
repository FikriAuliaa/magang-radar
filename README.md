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

### Database (Neon Postgres + Drizzle)

The schema lives in `web/src/db/schema.ts` and is the single source of truth; the pipeline
uses plain SQL against the same tables.

```bash
cd web
npm run db:generate -- --name <change>   # write a new migration into web/drizzle/
npm run db:migrate                       # apply migrations to DATABASE_URL
npm run db:seed                          # idempotent: profile row + one row per source
```

Tables: `sources`, `raw_items` (immutable ingest log, unique `content_hash`), `jobs`,
`job_sources` (lineage), `applications`, `application_events`, `profile` (single row),
`push_subscriptions`, `pipeline_runs`.

Copy `.env.example` to `.env` in each folder and fill in values. Never commit `.env`.
