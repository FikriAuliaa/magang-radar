/**
 * Fictional data for the public /demo pages. Every company and posting here is invented;
 * nothing is read from the database. Dates are relative to `now` so the demo never goes stale.
 */
import { skillInsights } from "./insight";
import { scoreJob, type ScoreProfile, type WorkType } from "./score";
import { countryFromLocation } from "./text";
import type { ApplicationItem, InsightData, JobDetail, Profile, RunSummary, Stage } from "./types";

export const DEMO_PROFILE: Profile = {
  skills: [
    "Python",
    "SQL",
    "PostgreSQL",
    "Docker",
    "ETL",
    "Airflow",
    "Machine Learning",
    "LLM",
    "Automation",
  ],
  keywords: [
    "data",
    "data engineer",
    "etl",
    "analytics",
    "automation",
    "ai",
    "machine learning",
    "ml",
    "llm",
  ],
  excludedKeywords: ["senior", "lead", "manager"],
  locations: ["Surabaya", "Remote"],
  fields: ["data", "ai", "automation"],
  weights: {
    skills: 40,
    title_keywords: 20,
    internship: 15,
    location: 10,
    paid: 5,
    freshness: 5,
    deadline: 5,
    excluded_penalty: 30,
  },
};

type Seed = {
  title: string;
  company: string;
  location: string;
  remote?: boolean;
  type?: WorkType;
  paid?: boolean;
  months?: number;
  deadlineIn?: number;
  daysAgo: number;
  skills: string[];
  summary: string;
  sources: [string, string][];
};

const SEEDS: Seed[] = [
  {
    title: "Data Engineer Intern",
    company: "Arunika Data",
    location: "Surabaya, Jawa Timur",
    type: "internship",
    paid: true,
    months: 6,
    deadlineIn: 5,
    daysAgo: 0,
    skills: ["Python", "SQL", "Airflow", "PostgreSQL", "dbt"],
    summary:
      "Magang 6 bulan di tim data platform Arunika Data, Surabaya. Membangun pipeline ETL dengan Airflow dan PostgreSQL. Ada uang saku bulanan.",
    sources: [
      ["gmail-job-alerts", "email"],
      ["greenhouse", "greenhouse"],
    ],
  },
  {
    title: "Machine Learning Intern",
    company: "Kirana AI Studio",
    location: "Indonesia (Jarak jauh)",
    remote: true,
    type: "internship",
    paid: true,
    months: 4,
    daysAgo: 1,
    skills: ["Python", "PyTorch", "LLM", "SQL"],
    summary:
      "Magang remote membantu tim riset membangun fitur berbasis LLM dan mengevaluasi model. Dibayar, durasi 4 bulan.",
    sources: [["lever", "lever"]],
  },
  {
    title: "Automation Engineer Intern",
    company: "Samudra Logistik Digital",
    location: "Sidoarjo, Jawa Timur",
    type: "internship",
    paid: true,
    deadlineIn: 12,
    daysAgo: 0,
    skills: ["Python", "n8n", "Docker", "REST API"],
    summary:
      "Mengotomatiskan alur kerja operasional gudang dengan Python dan n8n. Lokasi Sidoarjo, hybrid dua hari di kantor.",
    sources: [["gmail-job-alerts", "email"]],
  },
  {
    title: "Data Analyst Intern",
    company: "Tirta Analitika",
    location: "Surabaya, Jawa Timur",
    type: "internship",
    months: 3,
    deadlineIn: 2,
    daysAgo: 2,
    skills: ["SQL", "Python", "Looker", "Excel"],
    summary:
      "Membuat dashboard dan analisis penjualan untuk klien ritel. Magang 3 bulan di Surabaya.",
    sources: [["instagram", "instagram"]],
  },
  {
    title: "AI Engineer Intern",
    company: "Lentera Teknologi",
    location: "Jakarta Selatan, Jakarta Raya",
    type: "internship",
    paid: true,
    daysAgo: 3,
    skills: ["Python", "LLM", "Docker", "PostgreSQL"],
    summary:
      "Membangun prototipe asisten berbasis LLM untuk layanan pelanggan. Lokasi Jakarta, berbayar.",
    sources: [["gmail-job-alerts", "email"]],
  },
  {
    title: "Data Platform Intern",
    company: "Meridian Pay",
    location: "Singapore",
    type: "internship",
    paid: true,
    months: 6,
    daysAgo: 1,
    skills: ["Python", "Spark", "Kafka", "SQL"],
    summary:
      "Magang di tim data platform perusahaan pembayaran regional. Fokus pada pipeline streaming dengan Kafka dan Spark.",
    sources: [["greenhouse", "greenhouse"]],
  },
  {
    title: "Backend Engineer Intern",
    company: "Pelita Edu",
    location: "Bandung, Jawa Barat",
    type: "internship",
    daysAgo: 4,
    skills: ["Go", "PostgreSQL", "Docker"],
    summary: "Mengembangkan layanan backend platform belajar daring. Lokasi Bandung.",
    sources: [["gmail-job-alerts", "email"]],
  },
  {
    title: "Analytics Engineer Intern",
    company: "Cakra Retail",
    location: "Remote",
    remote: true,
    type: "internship",
    paid: true,
    daysAgo: 6,
    skills: ["SQL", "dbt", "BigQuery"],
    summary: "Menyusun model data di BigQuery dengan dbt untuk tim analitik. Full remote.",
    sources: [["lever", "lever"]],
  },
  {
    title: "Junior Data Engineer",
    company: "Bahtera Insurtech",
    location: "Surabaya, Jawa Timur",
    type: "fulltime",
    paid: true,
    daysAgo: 2,
    skills: ["Python", "SQL", "Airflow", "AWS"],
    summary: "Posisi full-time untuk lulusan baru. Mengelola pipeline data klaim asuransi di AWS.",
    sources: [["gmail-job-alerts", "email"]],
  },
  {
    title: "Software Engineer Intern",
    company: "Nimbus Cloudworks",
    location: "Bangkok, Thailand",
    type: "internship",
    paid: true,
    daysAgo: 5,
    skills: ["TypeScript", "React", "Node.js"],
    summary: "Magang di tim produk, membangun fitur dashboard pelanggan dengan React dan Node.js.",
    sources: [["greenhouse", "greenhouse"]],
  },
  {
    title: "Business Intelligence Intern",
    company: "Tirta Analitika",
    location: "Surabaya, Jawa Timur",
    type: "internship",
    daysAgo: 8,
    skills: ["Power BI", "SQL", "Excel"],
    summary: "Membantu tim BI menyiapkan laporan mingguan untuk manajemen.",
    sources: [["gmail-job-alerts", "email"]],
  },
  {
    title: "Senior Data Scientist",
    company: "Meridian Pay",
    location: "Singapore",
    type: "fulltime",
    paid: true,
    daysAgo: 1,
    skills: ["Python", "Machine Learning", "SQL"],
    summary: "Posisi senior untuk memimpin model risiko kredit.",
    sources: [["greenhouse", "greenhouse"]],
  },
];

const DAY = 86_400_000;
const isoDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);

export type Demo = {
  jobs: JobDetail[];
  applications: ApplicationItem[];
  insight: InsightData;
  lastRun: RunSummary;
};

export function buildDemo(now: Date): Demo {
  const profile: ScoreProfile = {
    skills: DEMO_PROFILE.skills,
    keywords: DEMO_PROFILE.keywords,
    excluded_keywords: DEMO_PROFILE.excludedKeywords,
    locations: DEMO_PROFILE.locations,
    weights: DEMO_PROFILE.weights,
  };
  const jobs: JobDetail[] = SEEDS.map((s, i) => {
    const seen = new Date(now.getTime() - s.daysAgo * DAY - 3 * 3_600_000);
    const deadline =
      s.deadlineIn != null ? isoDate(new Date(now.getTime() + s.deadlineIn * DAY)) : null;
    const { score, breakdown } = scoreJob(
      {
        title: s.title,
        location: s.location,
        is_remote: s.remote ?? null,
        work_type: s.type ?? "unknown",
        is_paid: s.paid ?? null,
        deadline,
        skills: s.skills,
        posted_at: seen,
      },
      profile,
      now,
    );
    return {
      id: `demo-${i + 1}`,
      title: s.title,
      company: s.company,
      location: s.location,
      country: countryFromLocation(s.location),
      isRemote: s.remote ?? null,
      isPaid: s.paid ?? null,
      workType: s.type ?? "unknown",
      deadline,
      skills: s.skills,
      url: null,
      score,
      matchedSkills: breakdown.components.skills.matched ?? [],
      firstSeenAt: seen.toISOString(),
      sources: [...new Set(s.sources.map(([name]) => name))],
      igPost: s.sources.some(([name]) => name === "instagram")
        ? { username: "infomagang.demo", url: null }
        : null,
      triage: "new",
      summary: s.summary,
      durationMonths: s.months ?? null,
      postedAt: seen.toISOString(),
      lastSeenAt: now.toISOString(),
      scoreBreakdown: breakdown,
      sourceLinks: s.sources.map(([source, kind]) => ({
        source,
        kind,
        url: null,
        account: source === "instagram" ? "infomagang.demo" : null,
      })),
      application: null,
    };
  });

  const stages: [number, Stage, string][] = [
    [2, "saved", "Siapkan portofolio pipeline Airflow."],
    [4, "applied", "Dilamar lewat email HR."],
    [5, "applied", ""],
    [9, "interview", "Interview teknis Kamis, 10.00 WIB."],
    [1, "interview", "Tes SQL sudah dikirim."],
    [10, "rejected", "Ditolak, posisi sudah terisi."],
  ];
  const applications: ApplicationItem[] = stages.map(([idx, stage, notes], k) => {
    const j = jobs[idx];
    j.application = { id: k + 1, stage };
    j.triage = "saved";
    return {
      id: k + 1,
      stage,
      notes,
      appliedAt: stage === "saved" ? null : isoDate(new Date(now.getTime() - (k + 3) * DAY)),
      updatedAt: new Date(now.getTime() - k * DAY).toISOString(),
      job: {
        id: j.id,
        title: j.title,
        company: j.company,
        location: j.location,
        url: null,
        score: j.score,
      },
    };
  });

  const skillCounts = new Map<string, number>();
  for (const s of [...SEEDS, ...SEEDS.slice(0, 6), ...SEEDS.slice(0, 3)])
    for (const k of s.skills) skillCounts.set(k, (skillCounts.get(k) ?? 0) + 1);
  const counts = [...skillCounts]
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));

  const runs: InsightData["runs"] = Array.from({ length: 14 }, (_, k) => {
    // Daily runs at 23:00 UTC (06:00 WIB); the latest one is the most recent that already happened.
    const d = new Date(now.getTime() - (13 - k) * DAY);
    d.setUTCHours(23, 0, 0, 0);
    if (d.getTime() > now.getTime() - (13 - k) * DAY) d.setTime(d.getTime() - DAY);
    const status: RunSummary["status"] = k === 4 ? "failed" : k === 9 ? "partial" : "success";
    return {
      startedAt: d.toISOString(),
      status,
      jobsNew: status === "failed" ? 0 : [12, 8, 15, 6, 0, 9, 11, 7, 14, 5, 10, 13, 8, 12][k],
      durationSec: status === "failed" ? 40 : 180 + k * 7,
    };
  });
  const weekly = Array.from({ length: 8 }, (_, k) => ({
    week: isoDate(new Date(now.getTime() - (7 - k) * 7 * DAY)),
    count: [34, 41, 38, 52, 47, 60, 55, 63][k],
  }));

  return {
    jobs,
    applications,
    lastRun: {
      startedAt: runs[runs.length - 1].startedAt,
      finishedAt: null,
      status: "success",
      jobsNew: 12,
    },
    insight: {
      windowDays: 30,
      jobsInWindow: 214,
      ...skillInsights(counts, DEMO_PROFILE.skills),
      weekly,
      companies: [
        { company: "Tirta Analitika", count: 9 },
        { company: "Meridian Pay", count: 7 },
        { company: "Arunika Data", count: 6 },
        { company: "Samudra Logistik Digital", count: 5 },
        { company: "Kirana AI Studio", count: 4 },
        { company: "Nimbus Cloudworks", count: 3 },
      ],
      funnel: { saved: 6, applied: 5, interview: 2, offer: 0, rejected: 1, responded: 3 },
      runs,
      instagramAccounts: [
        { account: "infomagang.demo", count: 11 },
        { account: "loker.surabaya.demo", count: 6 },
      ],
    },
  };
}
