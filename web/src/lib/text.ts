/**
 * Text normalization — a 1:1 port of pipeline/src/magang_radar/normalize.py.
 * Parity is enforced by text.test.ts against pipeline/tests/fixtures/text_cases.json.
 */
import SKILL_ALIASES from "./skill-aliases.json";

const ALIASES: Record<string, string> = SKILL_ALIASES;

const COMPANY_STOPWORDS = new Set([
  "pt",
  "tbk",
  "cv",
  "indonesia",
  "inc",
  "ltd",
  "llc",
  "co",
  "corp",
  "corporation",
  "company",
  "limited",
  "pte",
  "persero",
  "group",
]);

// Python's \w (Unicode letters, digits, underscore).
const W = "\\p{L}\\p{N}_";

function stripAccents(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "");
}

function pySplit(s: string): string[] {
  return s.split(/\s+/u).filter(Boolean);
}

export function normalizeCompany(name: string | null | undefined): string {
  if (!name) return "";
  const s = stripAccents(name)
    .toLowerCase()
    .replace(new RegExp(`[^${W}\\s]`, "gu"), " ");
  return pySplit(s)
    .filter((t) => !COMPANY_STOPWORDS.has(t))
    .join(" ");
}

export function normalizeTitle(title: string): string {
  let s = stripAccents(title).toLowerCase();
  s = s.replace(/\[[^\]]*\]|\([^)]*\)/gu, " ");
  s = s.replace(new RegExp(`[^${W}\\s+#/]`, "gu"), " ");
  return s.replace(/\s+/gu, " ").trim();
}

export function canonicalSkill(skill: string): string {
  const key = skill.trim().toLowerCase().replace(/\s+/gu, " ");
  return ALIASES[key] ?? skill.trim();
}

export function normalizeSkills(skills: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of skills) {
    if (!raw || !raw.trim()) continue;
    const canon = canonicalSkill(raw);
    if (!seen.has(canon.toLowerCase())) {
      seen.add(canon.toLowerCase());
      out.push(canon);
    }
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** Whole-word, case-insensitive match (so 'ai' does not match 'maintain'). */
export function containsKeyword(text: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  return new RegExp(`(?<![${W}])${escapeRegExp(kw)}(?![${W}])`, "u").test(text.toLowerCase());
}
