"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import {
  type AccountCheck,
  checkInstagramAccount,
  normalizeUsername,
  USERNAME_RE,
} from "@/lib/instagram";

export type AddAccountState = { error?: string; message?: string };

const statusOf = (c: AccountCheck) => (c.ok ? "ok" : c.status === "token" ? "error" : c.status);

export async function addInstagramAccount(
  _prev: AddAccountState,
  formData: FormData,
): Promise<AddAccountState> {
  await requireAuth();
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const label =
    String(formData.get("label") ?? "")
      .trim()
      .slice(0, 60) || null;
  if (!USERNAME_RE.test(username))
    return { error: "Username hanya boleh huruf kecil, angka, titik, dan garis bawah." };
  const check = await checkInstagramAccount(username);
  const { rows } = await db().execute(sql`
    insert into instagram_accounts (username, label, last_status, last_error, last_checked_at)
    values (${username}, ${label}, ${statusOf(check)}::instagram_status, ${check.ok ? null : check.message}, now())
    on conflict (username) do nothing returning id`);
  if (!rows.length) return { error: `@${username} sudah ada di daftar.` };
  revalidatePath("/settings");
  return check.ok
    ? { message: `@${username} ditambahkan (${check.mediaCount ?? "?"} postingan).` }
    : { message: `@${username} ditambahkan, tapi: ${check.message}` };
}

const Id = z.number().int().positive();

export async function setInstagramAccountEnabled(id: number, enabled: boolean): Promise<void> {
  await requireAuth();
  await db().execute(
    sql`update instagram_accounts set enabled = ${z.boolean().parse(enabled)} where id = ${Id.parse(id)}`,
  );
  revalidatePath("/settings");
}

export async function deleteInstagramAccount(id: number): Promise<void> {
  await requireAuth();
  await db().execute(sql`delete from instagram_accounts where id = ${Id.parse(id)}`);
  revalidatePath("/settings");
}

/** Test Business Discovery for one username and record the result on the account row. */
export async function checkAccount(id: number, username: string): Promise<AccountCheck> {
  await requireAuth();
  const u = normalizeUsername(username);
  if (!USERNAME_RE.test(u)) return { ok: false, status: "error", message: "Username tidak valid." };
  const check = await checkInstagramAccount(u);
  await db().execute(sql`
    update instagram_accounts set last_status = ${statusOf(check)}::instagram_status,
      last_error = ${check.ok ? null : check.message}, last_checked_at = now()
    where id = ${Id.parse(id)}`);
  revalidatePath("/settings");
  return check;
}
