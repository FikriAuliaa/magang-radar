"use server";

import Anthropic from "@anthropic-ai/sdk";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { analyzeCvPdf, type CvAnalysis } from "@/lib/cv";
import { customKeywords, fieldKeywords } from "@/lib/fields";
import { saveProfileAndRescore } from "@/lib/profile-store";
import { DEFAULT_WEIGHTS, scoreJob, type ScoreWeights } from "@/lib/score";
import { canonicalSkill, normalizeSkills } from "@/lib/text";

// Vercel caps request bodies at 4.5 MB; CVs are usually well under 1 MB.
const MAX_PDF_BYTES = 4 * 1024 * 1024 - 64 * 1024;

export type CvMatch = {
  id: string;
  title: string;
  company: string | null;
  score: number;
  matched: string[];
};
export type CvState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | {
      status: "ok";
      analysis: CvAnalysis;
      skills: string[];
      newSkills: string[];
      marketGaps: { skill: string; count: number }[];
      matches: CvMatch[];
    };

const lower = (s: string) => canonicalSkill(s).toLowerCase();

/** Read a CV (PDF) with Claude and compare it with the profile and current openings. Nothing is stored. */
export async function analyzeCv(_prev: CvState, formData: FormData): Promise<CvState> {
  await requireAuth();
  const file = formData.get("cv");
  if (!(file instanceof File) || file.size === 0)
    return { status: "error", error: "Pilih file CV dulu." };
  if (file.type !== "application/pdf") return { status: "error", error: "CV harus berformat PDF." };
  if (file.size > MAX_PDF_BYTES) return { status: "error", error: "Ukuran CV maksimal 4 MB." };

  let analysis: CvAnalysis;
  try {
    analysis = await analyzeCvPdf(Buffer.from(await file.arrayBuffer()).toString("base64"));
  } catch (err) {
    const msg =
      err instanceof Anthropic.APIError
        ? `API ${err.status ?? ""}: ${err.message}`
        : (err as Error).message;
    return { status: "error", error: `CV gagal dibaca: ${msg}` };
  }
  const skills = normalizeSkills(analysis.skills);
  const cvSet = new Set(skills.map(lower));

  const [profileRes, skillRes, jobsRes] = await Promise.all([
    db().execute(
      sql`select skills, excluded_keywords, locations, weights from profile where id = 1`,
    ),
    db().execute(sql`
      select skill, count(*)::int as count from jobs, unnest(skills) as skill
      where first_seen_at >= now() - interval '30 days' group by skill order by count desc limit 40`),
    db().execute(sql`
      select id, title, company, location, is_remote, work_type, is_paid, deadline, skills, posted_at, first_seen_at
      from jobs where triage = 'new'`),
  ]);
  const p = profileRes.rows[0] ?? {};
  const profileSkills = new Set(((p.skills as string[]) ?? []).map(lower));

  const cvProfile = {
    skills,
    keywords: [
      ...new Set([
        ...fieldKeywords(analysis.fields),
        ...analysis.target_roles.map((r) => r.toLowerCase()),
      ]),
    ],
    excluded_keywords: (p.excluded_keywords as string[]) ?? [],
    locations: (p.locations as string[]) ?? [],
    weights: { ...DEFAULT_WEIGHTS, ...((p.weights as Partial<ScoreWeights>) ?? {}) },
  };
  const now = new Date();
  const matches = jobsRes.rows
    .map((r) => {
      const { score, breakdown } = scoreJob(
        {
          title: r.title as string,
          location: r.location as string | null,
          is_remote: r.is_remote as boolean | null,
          work_type: r.work_type as never,
          is_paid: r.is_paid as boolean | null,
          deadline: r.deadline as string | null,
          skills: r.skills as string[],
          posted_at: r.posted_at as string | null,
          first_seen_at: r.first_seen_at as string | null,
        },
        cvProfile,
        now,
      );
      return {
        id: r.id as string,
        title: r.title as string,
        company: (r.company as string) ?? null,
        score,
        matched: breakdown.components.skills.matched ?? [],
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return {
    status: "ok",
    analysis,
    skills,
    newSkills: skills.filter((s) => !profileSkills.has(lower(s))),
    marketGaps: skillRes.rows
      .map((r) => ({ skill: r.skill as string, count: Number(r.count) }))
      .filter((g) => !cvSet.has(lower(g.skill)))
      .slice(0, 8),
    matches,
  };
}

const Apply = z.object({
  skills: z.array(z.string().max(80)).max(80),
  fields: z.array(z.string()).max(20),
  roles: z.array(z.string().max(80)).max(20),
});

/** Merge CV results into the profile (never removes what the user already has). */
export async function applyCvToProfile(input: unknown): Promise<{ rescored: number }> {
  await requireAuth();
  const a = Apply.parse(input);
  const { rows } = await db().execute(
    sql`select skills, keywords, excluded_keywords, locations, fields from profile where id = 1`,
  );
  const p = rows[0] ?? {};
  const fields = [...new Set([...((p.fields as string[]) ?? []), ...a.fields])];
  const custom = customKeywords((p.keywords as string[]) ?? [], (p.fields as string[]) ?? []);
  const rescored = await saveProfileAndRescore({
    fields,
    customKeywords: [...custom, ...a.roles.map((r) => r.toLowerCase())],
    skills: [...((p.skills as string[]) ?? []), ...a.skills],
    excludedKeywords: (p.excluded_keywords as string[]) ?? [],
    locations: (p.locations as string[]) ?? [],
  });
  revalidatePath("/", "layout");
  return { rescored };
}
