"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { STAGES } from "@/lib/types";

const Move = z.object({ id: z.number().int().positive(), stage: z.enum(STAGES) });

/** Move an application to another stage and log the transition in application_events. */
export async function moveApplication(id: number, stage: string): Promise<void> {
  await requireAuth();
  const m = Move.parse({ id, stage });
  await db().execute(sql`
    with old as (select id, stage from applications where id = ${m.id} for update),
    upd as (
      update applications a
      set stage = ${m.stage}::application_stage,
          updated_at = now(),
          applied_at = case
            when ${m.stage} = 'applied' and a.applied_at is null
            then (now() at time zone 'Asia/Jakarta')::date else a.applied_at end
      from old
      where a.id = old.id and old.stage <> ${m.stage}::application_stage
      returning a.id, old.stage as from_stage
    )
    insert into application_events (application_id, from_stage, to_stage)
    select id, from_stage, ${m.stage}::application_stage from upd`);
  revalidatePath("/tracker");
  revalidatePath("/jobs/[id]", "page");
}

export async function updateNotes(id: number, notes: string): Promise<void> {
  await requireAuth();
  const n = z.string().max(5000).parse(notes);
  await db().execute(
    sql`update applications set notes = ${n}, updated_at = now() where id = ${z.number().int().parse(id)}`,
  );
  revalidatePath("/tracker");
}
