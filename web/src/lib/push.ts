import "server-only";

import { sql } from "drizzle-orm";
import * as webpush from "web-push";

import { db } from "@/db";

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

function configure(): void {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) throw new Error("VAPID_* env vars are not set");
  webpush.setVapidDetails(subject, pub, priv);
}

/** Send to every stored subscription; drop the ones the push service says are gone. */
export async function sendToAll(
  payload: PushPayload,
): Promise<{ sent: number; removed: number; failed: number }> {
  configure();
  const { rows } = await db().execute(sql`select endpoint, keys from push_subscriptions`);
  let sent = 0;
  let removed = 0;
  let failed = 0;
  await Promise.all(
    rows.map(async (r) => {
      const endpoint = r.endpoint as string;
      try {
        await webpush.sendNotification(
          { endpoint, keys: r.keys as { p256dh: string; auth: string } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 12 },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db().execute(sql`delete from push_subscriptions where endpoint = ${endpoint}`);
          removed++;
        } else {
          failed++;
        }
      }
    }),
  );
  return { sent, removed, failed };
}
