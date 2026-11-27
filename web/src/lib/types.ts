/** View models shared by real pages and the /demo pages (which use src/lib/demo-data.ts). */
import type { ScoreBreakdown, WorkType } from "./score";

export type Stage = "saved" | "applied" | "interview" | "offer" | "rejected";
export const STAGES: Stage[] = ["saved", "applied", "interview", "offer", "rejected"];

export type JobListItem = {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  country: string | null;
  isRemote: boolean | null;
  isPaid: boolean | null;
  workType: WorkType;
  deadline: string | null;
  skills: string[];
  url: string | null;
  score: number;
  matchedSkills: string[];
  firstSeenAt: string;
  sources: string[];
  triage: "new" | "saved" | "dismissed";
};

export type JobDetail = JobListItem & {
  summary: string | null;
  durationMonths: number | null;
  postedAt: string | null;
  lastSeenAt: string;
  scoreBreakdown: ScoreBreakdown | null;
  sourceLinks: { source: string; kind: string; url: string | null }[];
  application: { id: number; stage: Stage } | null;
};

export type ApplicationItem = {
  id: number;
  stage: Stage;
  notes: string;
  appliedAt: string | null;
  updatedAt: string;
  job: {
    id: string;
    title: string;
    company: string | null;
    location: string | null;
    url: string | null;
    score: number;
  };
};

export type RunSummary = {
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "success" | "partial" | "failed";
  jobsNew: number;
};

export type Profile = {
  skills: string[];
  keywords: string[];
  excludedKeywords: string[];
  locations: string[];
  weights: Record<string, number>;
  fields: string[];
};

export type InsightData = {
  windowDays: number;
  jobsInWindow: number;
  topSkills: { skill: string; count: number; inProfile: boolean }[];
  gaps: { skill: string; count: number }[];
  weekly: { week: string; count: number }[];
  companies: { company: string; count: number }[];
  funnel: {
    saved: number;
    applied: number;
    interview: number;
    offer: number;
    rejected: number;
    responded: number;
  };
  runs: {
    startedAt: string;
    status: RunSummary["status"];
    jobsNew: number;
    durationSec: number | null;
  }[];
};
