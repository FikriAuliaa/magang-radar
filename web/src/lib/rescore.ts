import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { scoreJob, type ScoreProfile } from "./score";

/** Recompute score + breakdown for every job still in triage 'new' (after a profile change). */
export async function rescoreNewJobs(profile: ScoreProfile, now = new Date()): Promise<number> {
  const { rows } = await db().execute(sql`
    select id, title, location, is_remote, work_type, is_paid, deadline, skills, posted_at, first_seen_at
    from jobs where triage = 'new'`);
  if (!rows.length) return 0;
  const updates = rows.map((r) => {
    const { score, breakdown } = scoreJob(
      {
        title: r.title as string,
        location: r.location as string | null,
        is_remote: r.is_remote as boolean | null,
        work_type: r.work_type as never,
        is_paid: r.is_paid as boolean | null,
        deadline: r.deadline as string | null,
        skills: r.skills as string[],
        posted_at: r.posted_at as string | null,
        first_seen_at: r.first_seen_at as string | null,
      },
      profile,
      now,
    );
    return { id: r.id as string, score, breakdown };
  });
  // One json parameter (see sql-helpers.ts for why arrays are not passed directly).
  await db().execute(sql`
    update jobs j set score = v.score, score_breakdown = v.breakdown
    from jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) as v(id uuid, score numeric, breakdown jsonb)
    where j.id = v.id`);
  return updates.length;
}
