"use server";

import { createHash } from "node:crypto";

import Anthropic from "@anthropic-ai/sdk";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { textArray } from "@/lib/sql-helpers";
import { findDuplicate, makeDedupKey, WINDOW_DAYS } from "@/lib/dedup";
import { type ExtractedJob, ExtractedJobSchema, extractJob, type ImageInput } from "@/lib/extract";
import { scoreJob, todayWib } from "@/lib/score";
import { countryFromLocation, normalizeCompany, normalizeSkills, normalizeTitle } from "@/lib/text";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ExtractState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | {
      status: "ok";
      extracted: ExtractedJob;
      input: { url: string | null; text: string | null; account: string | null; hadImage: boolean };
    };

const clean = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
};

/** Step 1: run Claude over the pasted text and/or screenshot. Nothing is stored. */
export async function extractManual(
  _prev: ExtractState,
  formData: FormData,
): Promise<ExtractState> {
  await requireAuth();
  const url = clean(formData.get("url"));
  const text = clean(formData.get("text"));
  const account = clean(formData.get("account"));
  const file = formData.get("image");

  let image: ImageInput | null = null;
  if (file instanceof File && file.size > 0) {
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      return { status: "error", error: "Gambar harus JPG atau PNG." };
    }
    if (file.size > MAX_IMAGE_BYTES) return { status: "error", error: "Gambar maksimal 5 MB." };
    image = {
      mediaType: file.type as ImageInput["mediaType"],
      base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
    };
  }
  if (url && !/^https?:\/\//i.test(url))
    return { status: "error", error: "Link harus diawali http(s)://" };
  if (!text && !image) {
    return {
      status: "error",
      error:
        "Tempel teks lowongan atau unggah screenshot. Link saja tidak cukup karena tidak dibuka.",
    };
  }
  try {
    const extracted = await extractJob({ text, url, account, image, today: todayWib(new Date()) });
    if (!extracted.url && url) extracted.url = url;
    return { status: "ok", extracted, input: { url, text, account, hadImage: Boolean(image) } };
  } catch (err) {
    const msg =
      err instanceof Anthropic.APIError
        ? `API ${err.status ?? ""}: ${err.message}`
        : (err as Error).message;
    return { status: "error", error: `Ekstraksi gagal: ${msg}` };
  }
}

export type SaveState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "ok"; jobId: string; merged: boolean };

const SaveSchema = ExtractedJobSchema.extend({
  title: z.string().trim().min(1, "Judul wajib diisi"),
  deadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  source_url: z.string().nullable(),
  source_text: z.string().nullable(),
  account: z.string().nullable(),
});

const tri = (v: FormDataEntryValue | null) => (v === "true" ? true : v === "false" ? false : null);

/** Step 2: store the reviewed posting as a manual raw_item, then dedup + score like the pipeline. */
export async function saveManual(_prev: SaveState, formData: FormData): Promise<SaveState> {
  await requireAuth();
  const parsed = SaveSchema.safeParse({
    title: clean(formData.get("title")) ?? "",
    company: clean(formData.get("company")),
    location: clean(formData.get("location")),
    is_remote: tri(formData.get("is_remote")),
    work_type: formData.get("work_type") ?? "unknown",
    is_paid: tri(formData.get("is_paid")),
    duration_months: clean(formData.get("duration_months"))
      ? Number(formData.get("duration_months"))
      : null,
    deadline: clean(formData.get("deadline")),
    skills: String(formData.get("skills") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    summary_id: clean(formData.get("summary_id")),
    url: clean(formData.get("url")),
    source_url: clean(formData.get("source_url")),
    source_text: clean(formData.get("source_text")),
    account: clean(formData.get("account")),
  });
  if (!parsed.success)
    return { status: "error", error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  const { source_url, source_text, account, ...fields } = parsed.data;
  const job: ExtractedJob = { ...fields, skills: normalizeSkills(fields.skills) };
  const url = job.url ?? source_url;
  const now = new Date();

  const text = [source_text, `Title: ${job.title}`, job.company ? `Company: ${job.company}` : null]
    .filter(Boolean)
    .join("\n");
  const contentHash = createHash("sha256")
    .update(
      [
        "manual",
        url ?? "",
        normalizeTitle(job.title),
        normalizeCompany(job.company),
        (source_text ?? "").replace(/\s+/g, " ").trim().toLowerCase(),
      ].join("|"),
    )
    .digest("hex");
  const payload = {
    item: {
      source_kind: "manual",
      source_name: "manual",
      external_id: null,
      text,
      url,
      title_hint: job.title,
      company_hint: job.company,
      location_hint: job.location,
      payload: { account, link: source_url, had_image: formData.get("had_image") === "true" },
    },
    _extraction: job,
  };

  const companyNorm = normalizeCompany(job.company);
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
  const { rows: candRows } = await db().execute(
    sql`select id, company_norm, title from jobs where company_norm = ${companyNorm} and company_norm <> '' and last_seen_at >= ${since.toISOString()}`,
  );
  const match = findDuplicate(
    job.company,
    job.title,
    candRows.map((r) => ({
      jobId: r.id as string,
      companyNorm: r.company_norm as string,
      title: r.title as string,
    })),
  );

  // One statement: raw_item + (new job | touch existing) + lineage. Nothing happens if the
  // exact same posting was already added (content_hash conflict).
  let result;
  if (match) {
    result = await db().execute(sql`
      with src as (select id from sources where name = 'manual'),
      r as (
        insert into raw_items (source_id, content_hash, payload, processed_at)
        select src.id, ${contentHash}, ${JSON.stringify(payload)}::jsonb, now() from src
        on conflict (content_hash) do nothing returning id, source_id
      ),
      j as (update jobs set last_seen_at = now() where id = ${match.jobId} and exists (select 1 from r) returning id)
      insert into job_sources (job_id, raw_item_id, source_id, url)
      select j.id, r.id, r.source_id, ${url} from j, r returning job_id`);
  } else {
    const { rows: prof } = await db().execute(
      sql`select skills, keywords, excluded_keywords, locations, weights from profile where id = 1`,
    );
    const p = prof[0];
    const { score, breakdown } = scoreJob(
      { ...job, posted_at: null, first_seen_at: now },
      {
        skills: (p?.skills as string[]) ?? [],
        keywords: (p?.keywords as string[]) ?? [],
        excluded_keywords: (p?.excluded_keywords as string[]) ?? [],
        locations: (p?.locations as string[]) ?? [],
        weights: (p?.weights as Record<string, number>) ?? {},
      },
      now,
    );
    result = await db().execute(sql`
      with src as (select id from sources where name = 'manual'),
      r as (
        insert into raw_items (source_id, content_hash, payload, processed_at)
        select src.id, ${contentHash}, ${JSON.stringify(payload)}::jsonb, now() from src
        on conflict (content_hash) do nothing returning id, source_id
      ),
      j as (
        insert into jobs (title, company, company_norm, location, country, is_remote, work_type, is_paid,
          duration_months, deadline, summary, skills, url, dedup_key, score, score_breakdown)
        select ${job.title}, ${job.company}, ${companyNorm}, ${job.location},
          ${countryFromLocation(job.location)}, ${job.is_remote},
          ${job.work_type}::work_type, ${job.is_paid}, ${job.duration_months}, ${job.deadline}::date,
          ${job.summary_id}, ${textArray(job.skills)}, ${url}, ${makeDedupKey(job.company, job.title)},
          ${score}, ${JSON.stringify(breakdown)}::jsonb
        where exists (select 1 from r)
        returning id
      )
      insert into job_sources (job_id, raw_item_id, source_id, url)
      select j.id, r.id, r.source_id, ${url} from j, r returning job_id`);
  }
  const jobId = result.rows[0]?.job_id as string | undefined;
  if (!jobId) return { status: "error", error: "Lowongan ini sudah pernah ditambahkan." };
  revalidatePath("/", "layout");
  return { status: "ok", jobId, merged: Boolean(match) };
}
