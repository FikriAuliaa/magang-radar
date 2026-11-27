/**
 * Profile-based job scoring (0-100) — a 1:1 port of pipeline/src/magang_radar/score.py.
 * Both implementations are tested against pipeline/tests/fixtures/score_cases.json.
 */
import { canonicalSkill, containsKeyword } from "./text";

export type WorkType = "internship" | "fulltime" | "parttime" | "contract" | "unknown";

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

export type ScoreProfile = {
  skills: string[];
  keywords: string[];
  excluded_keywords: string[];
  locations: string[];
  weights: Partial<ScoreWeights>;
};

export type ScoreInput = {
  title: string;
  location?: string | null;
  is_remote?: boolean | null;
  work_type?: WorkType;
  is_paid?: boolean | null;
  /** YYYY-MM-DD */
  deadline?: string | null;
  skills?: string[];
  posted_at?: string | Date | null;
  first_seen_at?: string | Date | null;
};

type Component = { points: number; max: number; matched?: string[] };

export type ScoreBreakdown = {
  components: {
    skills: Component;
    title_keywords: Component;
    internship: Component;
    location: Component;
    paid: Component;
    freshness: Component;
    deadline: Component;
  };
  penalties: { expired: boolean; excluded_keywords: string[]; excluded_points: number };
  subtotal: number;
  total: number;
};

const SKILLS_FOR_FULL_POINTS = 3;
const FRESH_MS = 3 * 24 * 60 * 60 * 1000;

// Weights are integers in practice, so exact .5 ties (where Python's round-half-even
// would differ) do not occur.
const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

/** Today's date in Asia/Jakarta as YYYY-MM-DD. */
export function todayWib(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const toDate = (v: string | Date | null | undefined) =>
  v == null ? null : v instanceof Date ? v : new Date(v);

export function scoreJob(
  job: ScoreInput,
  profile: ScoreProfile,
  now: Date,
): { score: number; breakdown: ScoreBreakdown } {
  const w: ScoreWeights = { ...DEFAULT_WEIGHTS, ...profile.weights };
  const today = todayWib(now);
  const skills = job.skills ?? [];

  const profileSkills = new Set(profile.skills.map((s) => canonicalSkill(s).toLowerCase()));
  const matched = skills.filter((s) => profileSkills.has(canonicalSkill(s).toLowerCase()));
  const skillRatio = Math.min(1, matched.length / SKILLS_FOR_FULL_POINTS);

  const kwHits = profile.keywords.filter((k) => containsKeyword(job.title, k));

  const locText = (job.location ?? "").toLowerCase();
  const locHit =
    Boolean(job.is_remote) ||
    profile.locations.some((loc) => loc.trim() !== "" && locText.includes(loc.toLowerCase()));

  const seen = toDate(job.posted_at) ?? toDate(job.first_seen_at);
  const fresh = seen !== null && now.getTime() - seen.getTime() <= FRESH_MS;

  const deadline = job.deadline ?? null;
  const deadlineOk = deadline !== null && deadline >= today;
  const expired = deadline !== null && deadline < today;

  const components: ScoreBreakdown["components"] = {
    skills: { points: r2(w.skills * skillRatio), max: w.skills, matched },
    title_keywords: {
      points: r2(kwHits.length ? w.title_keywords : 0),
      max: w.title_keywords,
      matched: kwHits,
    },
    internship: {
      points: r2(job.work_type === "internship" ? w.internship : 0),
      max: w.internship,
    },
    location: { points: r2(locHit ? w.location : 0), max: w.location },
    paid: { points: r2(job.is_paid ? w.paid : 0), max: w.paid },
    freshness: { points: r2(fresh ? w.freshness : 0), max: w.freshness },
    deadline: { points: r2(deadlineOk ? w.deadline : 0), max: w.deadline },
  };
  const subtotal = Object.values(components).reduce((acc, c) => acc + c.points, 0);

  const excludedHits = profile.excluded_keywords.filter((k) => containsKeyword(job.title, k));
  const penalty = excludedHits.length ? w.excluded_penalty : 0;
  let total = expired ? 0 : Math.max(0, subtotal - penalty);
  total = r2(Math.min(100, total));

  return {
    score: total,
    breakdown: {
      components,
      penalties: { expired, excluded_keywords: excludedHits, excluded_points: r2(penalty) },
      subtotal: r2(subtotal),
      total,
    },
  };
}
