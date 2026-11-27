import { dayLabel } from "./format";
import type { JobListItem } from "./types";

export const FEATURED_MIN = 55;
export const LOW_MAX = 30;
const FEATURED_COUNT = 5;

export type Inbox = {
  featured: JobListItem[];
  groups: { label: string; jobs: JobListItem[] }[];
  low: JobListItem[];
};

/** Split new jobs into: best matches, the rest grouped by the day they arrived, and weak matches. */
export function buildInbox(jobs: JobListItem[], now = new Date()): Inbox {
  const byScore = [...jobs].sort((a, b) => b.score - a.score);
  const featured = byScore.filter((j) => j.score >= FEATURED_MIN).slice(0, FEATURED_COUNT);
  const taken = new Set(featured.map((j) => j.id));
  const rest = jobs.filter((j) => !taken.has(j.id));
  const low = rest.filter((j) => j.score < LOW_MAX).sort((a, b) => b.score - a.score);
  const mid = rest
    .filter((j) => j.score >= LOW_MAX)
    .sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt) || b.score - a.score);

  const groups: Inbox["groups"] = [];
  for (const j of mid) {
    const label = dayLabel(j.firstSeenAt, now);
    const g = groups.at(-1);
    if (g && g.label === label) g.jobs.push(j);
    else groups.push({ label, jobs: [j] });
  }
  for (const g of groups) g.jobs.sort((a, b) => b.score - a.score);
  return { featured, groups, low };
}
