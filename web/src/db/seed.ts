/**
 * Idempotent seed: one profile row and one row per source kind.
 * Run with: npm run db:seed
 */
import "dotenv/config";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import { DEFAULT_WEIGHTS, instagramAccounts, profile, sources } from "./schema";

const db = drizzle({ client: neon(process.env.DATABASE_URL!) });

const PROFILE = {
  id: 1,
  skills: [
    "Python",
    "SQL",
    "PostgreSQL",
    "Next.js",
    "Laravel",
    "Docker",
    "CI/CD",
    "ETL",
    "Data Engineering",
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
    "python",
    "backend",
  ],
  excludedKeywords: ["senior", "lead", "principal", "staff", "manager", "director", "head of"],
  locations: ["Surabaya", "Remote"],
  weights: DEFAULT_WEIGHTS,
};

const SOURCES: (typeof sources.$inferInsert)[] = [
  { kind: "email", name: "gmail-job-alerts", config: { label: "job-alerts" } },
  { kind: "greenhouse", name: "greenhouse", config: { config_file: "companies.yaml" } },
  { kind: "lever", name: "lever", config: { config_file: "companies.yaml" } },
  { kind: "manual", name: "manual", config: {} },
  { kind: "instagram", name: "instagram", config: { api: "graph-business-discovery" } },
];

async function main() {
  const p = await db.insert(profile).values(PROFILE).onConflictDoNothing().returning();
  const s = await db.insert(sources).values(SOURCES).onConflictDoNothing().returning();
  const ig = await db
    .insert(instagramAccounts)
    .values({ username: "maganginfo_", label: "Info magang" })
    .onConflictDoNothing()
    .returning();
  console.log(`seed: profile +${p.length}, sources +${s.length}, instagram accounts +${ig.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
