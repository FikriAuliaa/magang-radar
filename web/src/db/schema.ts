/**
 * Database schema — the single source of truth for both the web app and the pipeline.
 * The pipeline talks to these tables with plain SQL (psycopg); keep names in sync.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ---------- enums ----------

export const sourceKind = pgEnum("source_kind", [
  "email",
  "greenhouse",
  "lever",
  "manual",
  "instagram",
]);
export const workType = pgEnum("work_type", [
  "internship",
  "fulltime",
  "parttime",
  "contract",
  "unknown",
]);
export const triage = pgEnum("triage", ["new", "saved", "dismissed"]);
export const applicationStage = pgEnum("application_stage", [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
]);
export const runStatus = pgEnum("run_status", ["running", "success", "partial", "failed"]);
export const instagramStatus = pgEnum("instagram_status", [
  "ok",
  "not_found",
  "not_business",
  "error",
]);

// ---------- score weights ----------

export type ScoreWeights = {
  skills: number;
  title_keywords: number;
  internship: number;
  location: number;
  paid: number;
  freshness: number;
  deadline: number;
  excluded_penalty: number;
};

export const DEFAULT_WEIGHTS: ScoreWeights = {
  skills: 40,
  title_keywords: 20,
  internship: 15,
  location: 10,
  paid: 5,
  freshness: 5,
  deadline: 5,
  excluded_penalty: 30,
};

// ---------- tables ----------

export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  kind: sourceKind("kind").notNull(),
  name: text("name").notNull().unique(),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  enabled: boolean("enabled").notNull().default(true),
});

export const rawItems = pgTable(
  "raw_items",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id),
    externalId: text("external_id"),
    contentHash: text("content_hash").notNull().unique(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    fetchedAt: tstz("fetched_at").notNull().defaultNow(),
    processedAt: tstz("processed_at"),
    error: text("error"),
  },
  (t) => [
    index("raw_items_source_id_idx").on(t.sourceId),
    index("raw_items_unprocessed_idx")
      .on(t.fetchedAt)
      .where(sql`${t.processedAt} is null`),
  ],
);

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    company: text("company"),
    companyNorm: text("company_norm").notNull().default(""),
    location: text("location"),
    /** Derived from `location` (normalize.country_from_location / text.ts countryFromLocation). */
    country: text("country"),
    isRemote: boolean("is_remote"),
    workType: workType("work_type").notNull().default("unknown"),
    isPaid: boolean("is_paid"),
    durationMonths: integer("duration_months"),
    deadline: date("deadline", { mode: "string" }),
    summary: text("summary"),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    url: text("url"),
    postedAt: tstz("posted_at"),
    firstSeenAt: tstz("first_seen_at").notNull().defaultNow(),
    lastSeenAt: tstz("last_seen_at").notNull().defaultNow(),
    dedupKey: text("dedup_key").notNull(),
    score: numeric("score", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    scoreBreakdown: jsonb("score_breakdown").$type<Record<string, unknown>>().notNull().default({}),
    triage: triage("triage").notNull().default("new"),
  },
  (t) => [
    index("jobs_score_idx").on(t.score),
    index("jobs_first_seen_at_idx").on(t.firstSeenAt),
    index("jobs_dedup_key_idx").on(t.dedupKey),
    index("jobs_company_norm_idx").on(t.companyNorm),
    index("jobs_country_idx").on(t.country),
  ],
);

export const jobSources = pgTable(
  "job_sources",
  {
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    rawItemId: bigint("raw_item_id", { mode: "number" })
      .notNull()
      .references(() => rawItems.id, { onDelete: "cascade" }),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id),
    url: text("url"),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.rawItemId] })],
);

export const applications = pgTable("applications", {
  id: serial("id").primaryKey(),
  jobId: uuid("job_id")
    .notNull()
    .unique()
    .references(() => jobs.id, { onDelete: "cascade" }),
  stage: applicationStage("stage").notNull().default("saved"),
  appliedAt: date("applied_at", { mode: "string" }),
  notes: text("notes").notNull().default(""),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

export const applicationEvents = pgTable(
  "application_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    fromStage: applicationStage("from_stage"),
    toStage: applicationStage("to_stage").notNull(),
    at: tstz("at").notNull().defaultNow(),
  },
  (t) => [index("application_events_application_id_idx").on(t.applicationId)],
);

/** Single-row table: id is pinned to 1 by a check constraint. */
export const profile = pgTable(
  "profile",
  {
    id: integer("id").primaryKey().default(1),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    keywords: text("keywords")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    excludedKeywords: text("excluded_keywords")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    locations: text("locations")
      .array()
      .notNull()
      .default(sql`'{Surabaya,Remote}'::text[]`),
    weights: jsonb("weights").$type<ScoreWeights>().notNull().default(DEFAULT_WEIGHTS),
    /** Job fields the user is looking for (ids from web/src/lib/fields.ts); drives `keywords`. */
    fields: text("fields")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (t) => [check("profile_single_row", sql`${t.id} = 1`)],
);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  keys: jsonb("keys").$type<{ p256dh: string; auth: string }>().notNull(),
  createdAt: tstz("created_at").notNull().defaultNow(),
});

export const pipelineRuns = pgTable(
  "pipeline_runs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    startedAt: tstz("started_at").notNull().defaultNow(),
    finishedAt: tstz("finished_at"),
    status: runStatus("status").notNull().default("running"),
    stats: jsonb("stats").$type<Record<string, unknown>>().notNull().default({}),
    quality: jsonb("quality").$type<Record<string, unknown>>().notNull().default({}),
    error: text("error"),
  },
  (t) => [index("pipeline_runs_started_at_idx").on(t.startedAt)],
);

/** Instagram accounts read through the official Graph API (Business Discovery). Managed in Pengaturan. */
export const instagramAccounts = pgTable("instagram_accounts", {
  id: serial("id").primaryKey(),
  /** Without "@", lowercase. */
  username: text("username").notNull().unique(),
  label: text("label"),
  enabled: boolean("enabled").notNull().default(true),
  lastMediaId: text("last_media_id"),
  lastCheckedAt: tstz("last_checked_at"),
  lastStatus: instagramStatus("last_status"),
  lastError: text("last_error"),
  createdAt: tstz("created_at").notNull().defaultNow(),
});
