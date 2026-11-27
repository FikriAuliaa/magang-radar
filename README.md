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

### Pipeline

```bash
cd pipeline
uv run python -m magang_radar.main --dry-run --no-llm   # live APIs, heuristic extraction, no DB writes
uv run python -m magang_radar.main --dry-run            # same, with LLM extraction
uv run python -m magang_radar.main                      # full run, writes to Postgres
uv run python -m magang_radar.main --source lever       # one source only
```

Stages: **ingest** (Greenhouse/Lever public APIs, boards in `pipeline/config/companies.yaml`;
a cheap title filter keeps internship-like roles) → **pre-LLM dedup** (API sources already
give title + company, so repeats are merged without an LLM call) → **extract** (Claude Haiku,
structured output validated by pydantic, capped by `MAX_LLM_CALLS`, cached per `content_hash`)
→ **normalize** (company, title, canonical skills) → **dedup** (same company + rapidfuzz
`token_set_ratio ≥ 90` within 30 days; duplicates add a `job_sources` lineage row) → **score**
(0–100 with a stored breakdown) → **quality checks** → run summary in `pipeline_runs`.
A failing source makes the run `partial`, never aborts it.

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
