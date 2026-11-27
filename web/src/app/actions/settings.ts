"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { textArray } from "@/lib/sql-helpers";
import { rescoreNewJobs } from "@/lib/rescore";
import { DEFAULT_WEIGHTS, type ScoreWeights } from "@/lib/score";
import { normalizeSkills } from "@/lib/text";

export type SettingsState = { ok?: boolean; message?: string; error?: string };

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

const Weight = z
  .string()
  .trim()
  .regex(/^\d{1,3}$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(100));

export async function updateProfile(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAuth();
  const weights = {} as ScoreWeights;
  for (const key of Object.keys(DEFAULT_WEIGHTS) as (keyof ScoreWeights)[]) {
    const parsed = Weight.safeParse(formData.get(`w_${key}`) ?? "");
    if (!parsed.success) return { error: `Bobot "${key}" harus bilangan bulat 0-100.` };
    weights[key] = parsed.data;
  }
  const profile = {
    skills: normalizeSkills(list(formData.get("skills"))),
    keywords: list(formData.get("keywords")).map((k) => k.toLowerCase()),
    excluded_keywords: list(formData.get("excluded_keywords")).map((k) => k.toLowerCase()),
    locations: list(formData.get("locations")),
    weights,
  };
  await db().execute(sql`
    update profile set skills = ${textArray(profile.skills)}, keywords = ${textArray(profile.keywords)},
      excluded_keywords = ${textArray(profile.excluded_keywords)}, locations = ${textArray(profile.locations)},
      weights = ${JSON.stringify(weights)}::jsonb
    where id = 1`);
  const n = await rescoreNewJobs(profile);
  revalidatePath("/", "layout");
  return { ok: true, message: `Profil disimpan. ${n} lowongan dinilai ulang.` };
}
