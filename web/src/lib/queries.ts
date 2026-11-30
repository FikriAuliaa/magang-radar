import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ScoreBreakdown } from "./score";
import { skillInsights } from "./insight";
import type {
  ApplicationItem,
  InsightData,
  InstagramAccount,
  InstagramTokenStatus,
  JobDetail,
  JobListItem,
  Profile,
  RunSummary,
  Stage,
} from "./types";
import { requireAuth } from "./auth";

type Row = Record<string, unknown>;
/** ILIKE pattern for a user query, with LIKE wildcards escaped. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

function toListItem(r: Row): JobListItem {
  const breakdown = r.score_breakdown as ScoreBreakdown | null;
  return {
    id: r.id as string,
    title: r.title as string,
    company: (r.company as string) ?? null,
    location: (r.location as string) ?? null,
    country: (r.country as string) ?? null,
    isRemote: (r.is_remote as boolean) ?? null,
    isPaid: (r.is_paid as boolean) ?? null,
    workType: r.work_type as JobListItem["workType"],
    deadline: (r.deadline as string) ?? null,
    skills: (r.skills as string[]) ?? [],
    url: (r.url as string) ?? null,
    score: Number(r.score),
    matchedSkills: breakdown?.components?.skills?.matched ?? [],
    firstSeenAt: iso(r.first_seen_at)!,
    sources: (r.sources as string[]) ?? [],
    igPost: (r.ig_post as JobListItem["igPost"]) ?? null,
    triage: r.triage as JobListItem["triage"],
  };
}

export type JobFilters = {
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  country: string | null;
  q: string;
  limit: number;
};

export async function getTodayJobs(f: JobFilters): Promise<{ jobs: JobListItem[]; total: number }> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select j.*, coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}') as sources,
      count(*) over () as total,
      (select json_build_object('username', r.payload->'item'->'payload'->>'username', 'url', js2.url)
         from job_sources js2
         join sources s2 on s2.id = js2.source_id and s2.name = 'instagram'
         join raw_items r on r.id = js2.raw_item_id
        where js2.job_id = j.id order by r.fetched_at limit 1) as ig_post
    from jobs j
    left join job_sources js on js.job_id = j.id
    left join sources s on s.id = js.source_id
    where j.triage = 'new' and j.score >= ${f.minScore}
      ${f.remote ? sql`and j.is_remote is true` : sql``}
      ${f.paid ? sql`and j.is_paid is true` : sql``}
      ${f.country ? sql`and j.country = ${f.country}` : sql``}
      ${f.q ? sql`and (j.title ilike ${like(f.q)} or j.company ilike ${like(f.q)} or array_to_string(j.skills, ' ') ilike ${like(f.q)})` : sql``}
    group by j.id
    ${f.source ? sql`having ${f.source} = any(array_agg(s.name))` : sql``}
    order by j.score desc, j.first_seen_at desc
    limit ${f.limit}`);
  return { jobs: rows.map(toListItem), total: Number(rows[0]?.total ?? 0) };
}

export async function getSourceNames(): Promise<string[]> {
  await requireAuth();
  const { rows } = await db().execute(sql`select name from sources where enabled order by id`);
  return rows.map((r) => r.name as string);
}

/** Countries of current new jobs, most common first (for the filter). */
export async function getCountries(): Promise<{ country: string; n: number }[]> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select country, count(*)::int as n from jobs
    where triage = 'new' and country is not null
    group by country order by n desc, country`);
  return rows.map((r) => ({ country: r.country as string, n: Number(r.n) }));
}

export async function getLastRun(): Promise<RunSummary | null> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select started_at, finished_at, status, coalesce((stats->'totals'->>'jobs_new')::int, 0) as jobs_new
    from pipeline_runs order by started_at desc limit 1`);
  const r = rows[0];
  if (!r) return null;
  return {
    startedAt: iso(r.started_at)!,
    finishedAt: iso(r.finished_at),
    status: r.status as RunSummary["status"],
    jobsNew: Number(r.jobs_new),
  };
}

export async function getJob(id: string): Promise<JobDetail | null> {
  await requireAuth();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows } = await db().execute(sql`
    select j.*, a.id as app_id, a.stage as app_stage,
      coalesce((select json_agg(json_build_object('source', s.name, 'kind', s.kind, 'url', js.url,
                  'account', (select r.payload->'item'->'payload'->>'username' from raw_items r where r.id = js.raw_item_id)) order by s.id)
                from job_sources js join sources s on s.id = js.source_id where js.job_id = j.id), '[]') as source_links
    from jobs j left join applications a on a.job_id = j.id
    where j.id = ${id}`);
  const r = rows[0];
  if (!r) return null;
  const links = r.source_links as JobDetail["sourceLinks"];
  return {
    ...toListItem({ ...r, sources: [...new Set(links.map((l) => l.source))] }),
    summary: (r.summary as string) ?? null,
    durationMonths: (r.duration_months as number) ?? null,
    postedAt: iso(r.posted_at),
    lastSeenAt: iso(r.last_seen_at)!,
    scoreBreakdown: (r.score_breakdown as ScoreBreakdown) ?? null,
    sourceLinks: links,
    application: r.app_id ? { id: Number(r.app_id), stage: r.app_stage as Stage } : null,
  };
}

export async function getApplications(): Promise<ApplicationItem[]> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select a.*, j.title, j.company, j.location, j.url, j.score
    from applications a join jobs j on j.id = a.job_id
    order by a.updated_at desc`);
  return rows.map((r) => ({
    id: Number(r.id),
    stage: r.stage as ApplicationItem["stage"],
    notes: (r.notes as string) ?? "",
    appliedAt: (r.applied_at as string) ?? null,
    updatedAt: iso(r.updated_at)!,
    job: {
      id: r.job_id as string,
      title: r.title as string,
      company: (r.company as string) ?? null,
      location: (r.location as string) ?? null,
      url: (r.url as string) ?? null,
      score: Number(r.score),
    },
  }));
}

export async function getProfile(): Promise<Profile> {
  await requireAuth();
  const { rows } = await db().execute(
    sql`select skills, keywords, excluded_keywords, locations, weights, fields from profile where id = 1`,
  );
  const r = rows[0] ?? {};
  return {
    skills: (r.skills as string[]) ?? [],
    keywords: (r.keywords as string[]) ?? [],
    excludedKeywords: (r.excluded_keywords as string[]) ?? [],
    locations: (r.locations as string[]) ?? [],
    weights: (r.weights as Record<string, number>) ?? {},
    fields: (r.fields as string[]) ?? [],
  };
}

const WINDOW_DAYS = 30;

export async function getInsight(): Promise<InsightData> {
  await requireAuth();
  const since = sql`now() - make_interval(days => ${WINDOW_DAYS})`;
  const [skills, weekly, companies, funnel, runs, totals, profile, igAccounts] = await Promise.all([
    db().execute(sql`
      select skill, count(*)::int as count
      from jobs, unnest(skills) as skill
      where first_seen_at >= ${since}
      group by skill order by count desc, skill limit 40`),
    db().execute(sql`
      select to_char(date_trunc('week', first_seen_at at time zone 'Asia/Jakarta'), 'YYYY-MM-DD') as week,
             count(*)::int as count
      from jobs where first_seen_at >= now() - interval '12 weeks'
      group by 1 order by 1`),
    db().execute(sql`
      select company, count(*)::int as count from jobs
      where first_seen_at >= ${since} and coalesce(company, '') <> ''
      group by company order by count desc, company limit 8`),
    db().execute(sql`
      with reached as (
        select a.id,
          bool_or(e.to_stage = 'applied' or a.applied_at is not null) as applied,
          bool_or(e.to_stage in ('interview', 'offer')) as interview,
          bool_or(e.to_stage = 'offer') as offer,
          bool_or(e.to_stage = 'rejected') as rejected
        from applications a left join application_events e on e.application_id = a.id
        group by a.id)
      select count(*)::int as saved,
        count(*) filter (where applied)::int as applied,
        count(*) filter (where interview)::int as interview,
        count(*) filter (where offer)::int as offer,
        count(*) filter (where rejected)::int as rejected,
        count(*) filter (where applied and (interview or offer or rejected))::int as responded
      from reached`),
    db().execute(sql`
      select started_at, status, coalesce((stats->'totals'->>'jobs_new')::int, 0) as jobs_new,
             extract(epoch from finished_at - started_at)::int as duration_sec
      from pipeline_runs order by started_at desc limit 30`),
    db().execute(sql`select count(*)::int as n from jobs where first_seen_at >= ${since}`),
    db().execute(sql`select skills from profile where id = 1`),
    db().execute(sql`
      select r.payload->'item'->'payload'->>'username' as account, count(distinct js.job_id)::int as count
      from job_sources js
      join sources s on s.id = js.source_id and s.name = 'instagram'
      join raw_items r on r.id = js.raw_item_id
      where r.fetched_at >= ${since}
      group by 1 order by count desc`),
  ]);
  const f = funnel.rows[0] ?? {};
  return {
    windowDays: WINDOW_DAYS,
    jobsInWindow: Number(totals.rows[0]?.n ?? 0),
    ...skillInsights(
      skills.rows.map((r) => ({ skill: r.skill as string, count: Number(r.count) })),
      (profile.rows[0]?.skills as string[]) ?? [],
    ),
    weekly: weekly.rows.map((r) => ({ week: r.week as string, count: Number(r.count) })),
    companies: companies.rows.map((r) => ({
      company: r.company as string,
      count: Number(r.count),
    })),
    funnel: {
      saved: Number(f.saved ?? 0),
      applied: Number(f.applied ?? 0),
      interview: Number(f.interview ?? 0),
      offer: Number(f.offer ?? 0),
      rejected: Number(f.rejected ?? 0),
      responded: Number(f.responded ?? 0),
    },
    runs: runs.rows
      .map((r) => ({
        startedAt: iso(r.started_at)!,
        status: r.status as RunSummary["status"],
        jobsNew: Number(r.jobs_new),
        durationSec: r.duration_sec == null ? null : Number(r.duration_sec),
      }))
      .reverse(),
    instagramAccounts: igAccounts.rows.map((r) => ({
      account: r.account as string,
      count: Number(r.count),
    })),
  };
}

/** Small side panel on Hari ini: how many applications sit in each stage. */
export async function getStageCounts(): Promise<Record<string, number>> {
  await requireAuth();
  const { rows } = await db().execute(
    sql`select stage, count(*)::int as n from applications group by stage`,
  );
  return Object.fromEntries(rows.map((r) => [r.stage as string, Number(r.n)]));
}

export async function getInstagramAccounts(): Promise<InstagramAccount[]> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select id, username, label, enabled, last_status, last_error, last_checked_at
    from instagram_accounts order by created_at, id`);
  return rows.map((r) => ({
    id: Number(r.id),
    username: r.username as string,
    label: (r.label as string) ?? null,
    enabled: Boolean(r.enabled),
    lastStatus: (r.last_status as InstagramAccount["lastStatus"]) ?? null,
    lastError: (r.last_error as string) ?? null,
    lastCheckedAt: iso(r.last_checked_at),
  }));
}

export async function getInstagramTokenStatus(): Promise<InstagramTokenStatus | null> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select started_at, stats->'sources'->'instagram' as ig
    from pipeline_runs where stats->'sources' ? 'instagram'
    order by started_at desc limit 1`);
  const r = rows[0];
  if (!r) return null;
  const ig = (r.ig ?? {}) as {
    token?: InstagramTokenStatus["token"];
    warnings?: string[];
    errors?: string[];
  };
  return {
    checkedAt: iso(r.started_at)!,
    token: ig.token ?? null,
    warnings: ig.warnings ?? [],
    errors: ig.errors ?? [],
  };
}
