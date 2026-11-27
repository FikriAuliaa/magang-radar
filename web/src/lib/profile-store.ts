import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { fieldKeywords, isFieldId } from "./fields";
import { rescoreNewJobs } from "./rescore";
import { DEFAULT_WEIGHTS, type ScoreWeights } from "./score";
import { textArray } from "./sql-helpers";
import { normalizeSkills } from "./text";

export type ProfileInput = {
  fields: string[];
  customKeywords: string[];
  skills: string[];
  excludedKeywords: string[];
  locations: string[];
  weights?: ScoreWeights;
};

/** Persist the profile (keywords = selected fields + custom) and re-score all new jobs. */
export async function saveProfileAndRescore(p: ProfileInput): Promise<number> {
  const fields = [...new Set(p.fields.filter(isFieldId))];
  const keywords = [
    ...new Set([
      ...fieldKeywords(fields),
      ...p.customKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean),
    ]),
  ];
  const skills = normalizeSkills(p.skills);
  const excluded = [
    ...new Set(p.excludedKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean)),
  ];
  const locations = [...new Set(p.locations.map((l) => l.trim()).filter(Boolean))];

  let weights = p.weights;
  if (!weights) {
    const { rows } = await db().execute(sql`select weights from profile where id = 1`);
    weights = { ...DEFAULT_WEIGHTS, ...((rows[0]?.weights as Partial<ScoreWeights>) ?? {}) };
  }
  await db().execute(sql`
    update profile set fields = ${textArray(fields)}, keywords = ${textArray(keywords)},
      skills = ${textArray(skills)}, excluded_keywords = ${textArray(excluded)},
      locations = ${textArray(locations)}, weights = ${JSON.stringify(weights)}::jsonb
    where id = 1`);
  return rescoreNewJobs({ skills, keywords, excluded_keywords: excluded, locations, weights });
}
