import { canonicalSkill } from "./text";
import type { InsightData } from "./types";

/** Split skill counts into "most wanted" (with profile flag) and "gaps" (wanted, not in profile). */
export function skillInsights(
  counts: { skill: string; count: number }[],
  profileSkills: string[],
  top = 12,
): Pick<InsightData, "topSkills" | "gaps"> {
  const mine = new Set(profileSkills.map((s) => canonicalSkill(s).toLowerCase()));
  const has = (s: string) => mine.has(canonicalSkill(s).toLowerCase());
  return {
    topSkills: counts.slice(0, top).map((c) => ({ ...c, inProfile: has(c.skill) })),
    gaps: counts.filter((c) => !has(c.skill)).slice(0, 8),
  };
}
