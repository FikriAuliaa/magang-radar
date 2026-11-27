/**
 * Parity tests: the TypeScript ports must produce exactly what the Python pipeline does
 * on the shared fixtures in pipeline/tests/fixtures/.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { findDuplicate, titleSimilarity } from "./dedup";
import { ratio, tokenSortRatio } from "./fuzz";
import { scoreJob, type ScoreInput, type ScoreProfile } from "./score";
import {
  containsKeyword,
  countryFromLocation,
  normalizeCompany,
  normalizeSkills,
  normalizeTitle,
} from "./text";

const FIXTURES = join(__dirname, "../../../pipeline/tests/fixtures");
const load = (name: string) => JSON.parse(readFileSync(join(FIXTURES, name), "utf8"));

const scoreCases = load("score_cases.json") as {
  now: string;
  profile: ScoreProfile;
  cases: {
    name: string;
    now?: string;
    job: ScoreInput;
    expected_score: number;
    expected_matched_skills?: string[];
  }[];
};
type Pair = { input: string; expected: string };
const text = load("text_cases.json") as {
  companies: Pair[];
  countries: { input: string; expected: string | null }[];
  titles: Pair[];
  keywords: { text: string; keyword: string; expected: boolean }[];
  similarity: {
    a: string;
    b: string;
    token_set_ratio: number;
    token_sort_ratio: number;
    ratio: number;
  }[];
};

describe("score parity", () => {
  it.each(scoreCases.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    const now = new Date(c.now ?? scoreCases.now);
    const { score, breakdown } = scoreJob(c.job, scoreCases.profile, now);
    expect(score).toBeCloseTo(c.expected_score, 2);
    expect(breakdown.total).toBe(score);
    if (c.expected_matched_skills) {
      expect(breakdown.components.skills.matched).toEqual(c.expected_matched_skills);
    }
  });
});

describe("text parity", () => {
  it.each(text.companies)("company $input", ({ input, expected }) =>
    expect(normalizeCompany(input)).toBe(expected),
  );
  it.each(text.countries)("country $input", ({ input, expected }) =>
    expect(countryFromLocation(input)).toBe(expected),
  );
  it.each(text.titles)("title $input", ({ input, expected }) =>
    expect(normalizeTitle(input)).toBe(expected),
  );
  it.each(text.keywords)("keyword $keyword in $text", ({ text: t, keyword, expected }) =>
    expect(containsKeyword(t, keyword)).toBe(expected),
  );
  it.each(text.similarity)("similarity $a ~ $b", (c) => {
    expect(titleSimilarity(c.a, c.b)).toBeCloseTo(c.token_set_ratio, 3);
    expect(ratio(normalizeTitle(c.a), normalizeTitle(c.b))).toBeCloseTo(c.ratio, 3);
    expect(tokenSortRatio(normalizeTitle(c.a), normalizeTitle(c.b))).toBeCloseTo(
      c.token_sort_ratio,
      3,
    );
  });
});

describe("skills and dedup", () => {
  it("canonicalizes and de-duplicates skills like Python", () => {
    expect(normalizeSkills(["python", "Postgres", "Python3", "postgresql", "", "dbt"])).toEqual([
      "Python",
      "PostgreSQL",
      "dbt",
    ]);
  });
  it("prefers the closest candidate on token_set ties and never merges without company", () => {
    const cands = [
      { jobId: "j1", companyNorm: "acme", title: "Software Engineer Intern Backend" },
      { jobId: "j2", companyNorm: "acme", title: "Software Engineer Intern" },
    ];
    expect(findDuplicate("Acme", "Software Engineer, Intern", cands)?.jobId).toBe("j2");
    expect(findDuplicate(null, "Software Engineer Intern", cands)).toBeNull();
    expect(findDuplicate("PT Acme Indonesia", "Marketing Intern", cands)).toBeNull();
  });
});

describe("demo data", () => {
  it("builds consistent fictional data without touching the database", async () => {
    const { buildDemo } = await import("./demo-data");
    const demo = buildDemo(new Date("2026-11-27T03:00:00Z"));
    expect(demo.jobs.length).toBeGreaterThan(8);
    expect(demo.jobs.every((j) => j.score >= 0 && j.score <= 100)).toBe(true);
    expect(
      demo.jobs.find((j) => j.title.startsWith("Senior"))?.scoreBreakdown?.penalties
        .excluded_keywords,
    ).toEqual(["senior"]);
    expect(demo.applications.every((a) => demo.jobs.some((j) => j.id === a.job.id))).toBe(true);
    expect(demo.insight.gaps.every((g) => !["Python", "SQL"].includes(g.skill))).toBe(true);
    for (const now of ["2026-11-27T03:00:00Z", "2026-11-27T23:30:00Z"]) {
      const d = buildDemo(new Date(now));
      expect(new Date(d.lastRun.startedAt).getTime()).toBeLessThanOrEqual(new Date(now).getTime());
    }
  });
});

describe("display clean-up", () => {
  it("cleans scraped titles without touching acronyms", async () => {
    const { cleanTitle, shortPlace } = await import("./format");
    expect(cleanTitle("[Cooperative Internship 2027] Data Internship BKK")).toBe(
      "Data Internship BKK",
    );
    expect(cleanTitle("[Summer Internship 2027] CEG Data Analytics Intern")).toBe(
      "CEG Data Analytics Intern",
    );
    expect(cleanTitle("IT OFFICER - BALI")).toBe("IT Officer - Bali");
    expect(cleanTitle("STAFF IT (PROJECT BASE)")).toBe("Staff IT (Project Base)");
    expect(cleanTitle("IT PROGRAMMER")).toBe("IT Programmer");
    expect(cleanTitle("DATA ANALYST")).toBe("Data Analyst");
    expect(cleanTitle("UI/UX Designer Intern")).toBe("UI/UX Designer Intern");
    expect(shortPlace("Surabaya, Jawa Timur")).toBe("Surabaya");
    expect(shortPlace("Jakarta Pusat, Jakarta Raya (Jarak jauh)")).toBe("Jakarta Pusat");
  });
});
