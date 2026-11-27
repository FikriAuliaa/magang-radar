import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ScoreBreakdown } from "./score";
import type { ApplicationItem, JobDetail, JobListItem, Profile, RunSummary, Stage } from "./types";
import { requireAuth } from "./auth";

type Row = Record<string, unknown>;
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
    triage: r.triage as JobListItem["triage"],
  };
}

export type JobFilters = {
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  country: string | null;
  limit: number;
};

export async function getTodayJobs(f: JobFilters): Promise<{ jobs: JobListItem[]; total: number }> {
  await requireAuth();
  const { rows } = await db().execute(sql`
    select j.*, coalesce(array_agg(distinct s.name) filter (where s.name is not null), '{}') as sources,
      count(*) over () as total
    from jobs j
    left join job_sources js on js.job_id = j.id
    left join sources s on s.id = js.source_id
    where j.triage = 'new' and j.score >= ${f.minScore}
      ${f.remote ? sql`and j.is_remote is true` : sql``}
      ${f.paid ? sql`and j.is_paid is true` : sql``}
      ${f.country ? sql`and j.country = ${f.country}` : sql``}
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
      coalesce((select json_agg(json_build_object('source', s.name, 'kind', s.kind, 'url', js.url) order by s.id)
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
    sql`select skills, keywords, excluded_keywords, locations, weights from profile where id = 1`,
  );
  const r = rows[0] ?? {};
  return {
    skills: (r.skills as string[]) ?? [],
    keywords: (r.keywords as string[]) ?? [],
    excludedKeywords: (r.excluded_keywords as string[]) ?? [],
    locations: (r.locations as string[]) ?? [],
    weights: (r.weights as Record<string, number>) ?? {},
  };
}
