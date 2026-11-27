/** Duplicate detection — port of pipeline/src/magang_radar/dedup.py. */
import { ratio, tokenSetRatio, tokenSortRatio } from "./fuzz";
import { normalizeCompany, normalizeTitle } from "./text";

export const TITLE_SIMILARITY_THRESHOLD = 90;
export const TITLE_SORT_THRESHOLD = 80;
export const WINDOW_DAYS = 30;

export type Candidate = { jobId: string; companyNorm: string; title: string };

export function makeDedupKey(company: string | null | undefined, title: string): string {
  return `${normalizeCompany(company)}|${normalizeTitle(title)}`;
}

export function titleSimilarity(a: string, b: string): number {
  return tokenSetRatio(normalizeTitle(a), normalizeTitle(b));
}

export function findDuplicate(
  company: string | null | undefined,
  title: string,
  candidates: Candidate[],
): Candidate | null {
  const companyNorm = normalizeCompany(company);
  if (!companyNorm) return null;
  const titleNorm = normalizeTitle(title);
  let best: { sim: number; tie: number; cand: Candidate } | null = null;
  for (const cand of candidates) {
    if (cand.companyNorm !== companyNorm) continue;
    const sim = titleSimilarity(title, cand.title);
    if (sim < TITLE_SIMILARITY_THRESHOLD) continue;
    if (tokenSortRatio(titleNorm, normalizeTitle(cand.title)) < TITLE_SORT_THRESHOLD) continue;
    const tie = ratio(titleNorm, normalizeTitle(cand.title));
    if (!best || sim > best.sim || (sim === best.sim && tie > best.tie)) {
      best = { sim, tie, cand };
    }
  }
  return best?.cand ?? null;
}
