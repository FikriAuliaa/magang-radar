# MagangRadar

Personal internship-job aggregator: a daily Python pipeline (ingest → LLM extract → dedup →
score → data quality → push) feeding a Next.js PWA through Postgres.

> Live: https://magang.fikriaulia.web.id (private) · public demo: https://magang.fikriaulia.web.id/demo
>
> Work in progress. The full portfolio README arrives in phase 7.

```mermaid
flowchart LR
  subgraph Sources
    G[Gmail job alerts<br/>IMAP]
    GH[Greenhouse / Lever<br/>public APIs]
    IG[Instagram accounts<br/>Graph API · Business Discovery]
  end
  subgraph Pipeline["Pipeline · GitHub Actions, daily 06:00 WIB"]
    I[ingest] --> X[LLM extract<br/>Claude Haiku] --> N[normalize] --> D[dedup] --> S[score] --> Q[quality]
  end
  G --> I
  GH --> I
  IG --> I
  Q --> DB[(Neon Postgres)]
  Q --> P[Web Push]
  DB <--> W[Next.js PWA · Vercel]
  M[Tambah manual<br/>text / screenshot] --> W
```

### Sources

| Source | How | Notes |
|---|---|---|
| Gmail job alerts | IMAP, App Password | LinkedIn, JobStreet, Glints, Kalibrr alerts sent to the owner; platform sites are never fetched |
| Greenhouse, Lever | public job-board APIs | boards in `pipeline/config/companies.yaml` |
| Instagram | official **Instagram Graph API (Business Discovery)** | accounts managed in Pengaturan; no scraping, no unofficial libraries, no automated logins |
| Manual | web form | pasted text and/or screenshot, extracted by Claude, reviewed before saving |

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
uv run python -m magang_radar.main --source instagram   # Instagram accounts only
uv run python -m magang_radar.main --gmail-since 2026-11-01   # backfill alert emails
```

Stages: **ingest** (Gmail job-alert emails over IMAP, Greenhouse/Lever public APIs with
boards in `pipeline/config/companies.yaml` and a cheap title filter for internship-like roles,
and Instagram posts via the Graph API) → **pre-LLM dedup** (API sources already
give title + company, so repeats are merged without an LLM call) → **extract** (Claude Haiku,
structured output validated by pydantic, capped by `MAX_LLM_CALLS`, cached per `content_hash`)
→ **normalize** (company, title, canonical skills, country from location) → **dedup** (same
company + rapidfuzz `token_set_ratio ≥ 90` and `token_sort_ratio ≥ 80` within 30 days;
duplicates add a `job_sources` lineage row, so a repost on Instagram, an alert email and a
Greenhouse listing for the same role end up as one job) → **score**
(0–100 with a stored breakdown) → **quality checks** → run summary in `pipeline_runs`.
A failing source makes the run `partial`, never aborts it. If new jobs score at least
`PUSH_MIN_SCORE`, one Web Push summary goes to every subscribed device (`notify.py`,
VAPID); subscriptions the push service reports as gone (404/410) are deleted.

**Gmail alerts.** LinkedIn, JobStreet, Glints and Kalibrr alerts land in one Gmail label
(`GMAIL_LABEL`). Each email is split into job "cards" (a job link plus its title, company,
location and salary lines) using per-sender rules in `pipeline/config/email_senders.yaml`;
emails from a known sender with an unrecognised layout are split by the LLM instead (max 5
per run). Platform websites are never fetched: data from them comes only from the owner's
own alert emails.

**Instagram.** Accounts that share internship openings (e.g. `@maganginfo_`) are listed in
`instagram_accounts` and managed from Pengaturan (add, check, disable, delete). Each run reads
their newest posts through the official Graph API Business Discovery endpoint
(`GET /{ig-user-id}?fields=business_discovery.username(...)`), paging until the last post seen
(25 for a new account, at most 50 per run). Each post becomes one raw item (caption, permalink,
timestamp, media type, image URLs; images are never downloaded). Extraction is caption-only and
Instagram-aware: disclaimers and hashtags are ignored, **one post listing several positions
becomes several jobs**, non-job posts yield none, and the registration link or email becomes the
job's `url` while the post's permalink is kept in `job_sources`. (Sending images by URL is not
possible: Instagram's robots.txt blocks Anthropic's fetcher.) A cheap filter skips captions that
hit an excluded keyword and none of the profile's keywords. Per-account errors (not found, not a
business/creator account) are recorded and skipped; rate-limit codes stop the source politely;
an invalid token marks the run `partial` with a warning instead of failing it.

*Token strategy.* The pipeline uses a **Page access token** derived from a 60-day user token
(`GET /me/accounts`). Verified on the live API: it is type `PAGE`, never expires, and
`business_discovery` works with it, so no refresh flow is needed. Meta still applies a 90-day
*data access* window, so every run checks the token with `debug_token`, stores its expiry and
data-access expiry in `pipeline_runs`, warns 14 days ahead (Pengaturan and a banner on Hari ini),
and stops the source up front if the token is invalid. Renewal takes about three minutes:
generate and extend a user token in Graph API Explorer, put it in `pipeline/.env` as
`IG_ACCESS_TOKEN`, and run `pipeline/scripts/install_ig_token.sh`, which installs the Page token
in GitHub Actions, Vercel and the local `.env` files without printing it.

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

### Web app

Next.js 16 (App Router, Cache Components) reading the same Postgres. Pages: **Hari ini**
(new jobs by score; filters for country, score, source, remote, paid), **Detail** (summary, score breakdown, source lineage),
**Tracker** (5-stage kanban; every move writes `application_events`), **Pengaturan**
(profile + weights; saving re-scores all new jobs), **Tambah manual** (paste text and/or a
screenshot → Claude extracts fields → review → saved through the same dedup + scoring).

**Insight** charts the most-requested skills (and gaps vs. the profile), jobs per week,
busiest companies, the application funnel with response rate, and pipeline run history.
**PWA**: `public/manifest.webmanifest` + `public/sw.js` (push + notification click);
devices subscribe from Pengaturan. **`/demo`** is a public, read-only copy of the app
built from fictional data in `src/lib/demo-data.ts`; it never touches the database.

Auth is single-user: `ADMIN_PASSWORD` → signed JWT cookie (`jose`), checked in
`src/proxy.ts` (Next 16's name for middleware) and again in every Server Action.

Scoring, normalization and dedup exist in Python (pipeline) and TypeScript (`web/src/lib/`).
Both are tested against the same fixtures in `pipeline/tests/fixtures/`
(`score_cases.json`, `text_cases.json`); `pipeline/scripts/export_shared.py` regenerates the
shared skill dictionary and text cases, and a pytest guard fails if they drift.

```bash
cd web
npm run dev        # http://localhost:3000
npm test           # TS/Python parity tests
```

Copy `.env.example` to `.env` in each folder and fill in values. Never commit `.env`.

## Deployment & operations

| Piece | Where | Notes |
|---|---|---|
| Web app | Vercel (Hobby), project root `web/` | every push to `main` deploys; env vars set in Vercel (Production) |
| Domain | `magang.fikriaulia.web.id` | CNAME to Vercel, TLS by Let's Encrypt via Vercel |
| Pipeline | GitHub Actions `.github/workflows/pipeline.yml` | cron `0 23 * * *` (06:00 WIB) + manual `workflow_dispatch` |
| Database | Neon Postgres (Singapore) | schema migrations: `cd web && npm run db:migrate` |

Run the pipeline by hand (optionally backfilling alert emails or a single source):

```bash
gh workflow run pipeline.yml
gh workflow run pipeline.yml -f source=gmail -f gmail_since=2026-11-01
gh workflow run pipeline.yml -f source=instagram
gh run watch
```

Secrets (GitHub Actions): `DATABASE_URL`, `ANTHROPIC_API_KEY`, `GMAIL_ADDRESS`,
`GMAIL_APP_PASSWORD`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `IG_ACCESS_TOKEN`,
`META_APP_SECRET`. Repository variables: `IG_USER_ID`, `META_APP_ID`, `GRAPH_API_VERSION`
(default `v27.0`), and optional `INSTAGRAM_ENABLED` (set `false` to turn Instagram off without a
code change), `PUSH_MIN_SCORE` (default 60), `MAX_LLM_CALLS` (default 150), `GMAIL_LABEL`.
A failed run turns the workflow red and GitHub emails the owner; a run killed mid-way is
marked `failed` at the start of the next one.
