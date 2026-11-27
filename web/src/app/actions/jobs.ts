"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";

const JobId = z.uuid();

/** Save a job: creates its application (stage 'saved') + first event, atomically. */
export async function saveJob(jobId: string): Promise<void> {
  await requireAuth();
  const id = JobId.parse(jobId);
  await db().execute(sql`
    with app as (
      insert into applications (job_id, stage) values (${id}, 'saved')
      on conflict (job_id) do nothing returning id
    ), ev as (
      insert into application_events (application_id, from_stage, to_stage)
      select id, null, 'saved' from app
    )
    update jobs set triage = 'saved' where id = ${id}`);
  revalidatePath("/", "layout");
}

export async function dismissJob(jobId: string): Promise<void> {
  await requireAuth();
  await db().execute(sql`update jobs set triage = 'dismissed' where id = ${JobId.parse(jobId)}`);
  revalidatePath("/", "layout");
}

export async function restoreJob(jobId: string): Promise<void> {
  await requireAuth();
  await db().execute(sql`update jobs set triage = 'new' where id = ${JobId.parse(jobId)}`);
  revalidatePath("/", "layout");
}
