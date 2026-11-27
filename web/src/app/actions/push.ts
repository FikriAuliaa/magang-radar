"use server";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { sendToAll } from "@/lib/push";

const Subscription = z.object({
  endpoint: z.url().startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export async function savePushSubscription(sub: unknown): Promise<void> {
  await requireAuth();
  const s = Subscription.parse(sub);
  await db().execute(sql`
    insert into push_subscriptions (endpoint, keys) values (${s.endpoint}, ${JSON.stringify(s.keys)}::jsonb)
    on conflict (endpoint) do update set keys = excluded.keys`);
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  await requireAuth();
  await db().execute(
    sql`delete from push_subscriptions where endpoint = ${z.string().parse(endpoint)}`,
  );
}

export async function sendTestPush(): Promise<{ sent: number; removed: number; failed: number }> {
  await requireAuth();
  return sendToAll({
    title: "Notifikasi tes",
    body: "Kalau ini muncul, notifikasi harian dari MagangRadar akan sampai ke perangkat ini.",
    url: "/",
    tag: "magangradar-test",
  });
}
