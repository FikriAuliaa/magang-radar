"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAuth } from "@/lib/auth";
import { canDispatch, dispatchPipeline } from "@/lib/github";
import {
  type AccountCheck,
  checkInstagramAccount,
  type InstagramPreview,
  normalizeUsername,
  parseInstagramInput,
  previewInstagramAccount,
  USERNAME_RE,
} from "@/lib/instagram";

export type AddAccountState = { error?: string; message?: string; added?: string };

const statusOf = (c: AccountCheck) => (c.ok ? "ok" : c.status === "token" ? "error" : c.status);

export type PreviewResult =
  | { kind: "profile"; preview: InstagramPreview; alreadyAdded: boolean }
  | { kind: "post"; url: string }
  | { kind: "invalid"; message: string };

/** Understand a username / profile link / post link, and preview the account before adding it. */
export async function previewInstagram(input: string): Promise<PreviewResult> {
  await requireAuth();
  const parsed = parseInstagramInput(String(input).slice(0, 300));
  if (parsed.kind !== "profile") return parsed;
  const [preview, existing] = await Promise.all([
    previewInstagramAccount(parsed.username),
    db().execute(sql`select 1 from instagram_accounts where username = ${parsed.username}`),
  ]);
  return { kind: "profile", preview, alreadyAdded: existing.rows.length > 0 };
}

/** Add an account from a username or profile link; it is checked against Business Discovery. */
export async function addInstagramAccount(
  _prev: AddAccountState,
  formData: FormData,
): Promise<AddAccountState> {
  await requireAuth();
  const parsed = parseInstagramInput(String(formData.get("username") ?? ""));
  if (parsed.kind === "post") {
    return { error: "Itu link postingan. Untuk satu postingan, pakai Tambah manual." };
  }
  if (parsed.kind === "invalid") return { error: parsed.message };
  const username = normalizeUsername(parsed.username);
  const label =
    String(formData.get("label") ?? "")
      .trim()
      .slice(0, 60) || null;
  const check = await checkInstagramAccount(username);
  const { rows } = await db().execute(sql`
    insert into instagram_accounts (username, label, last_status, last_error, last_checked_at)
    values (${username}, ${label}, ${statusOf(check)}::instagram_status, ${check.ok ? null : check.message}, now())
    on conflict (username) do nothing returning id`);
  if (!rows.length) return { error: `@${username} sudah ada di daftar.` };
  revalidatePath("/settings");
  return check.ok
    ? { message: `@${username} ditambahkan.`, added: username }
    : { message: `@${username} ditambahkan, tapi: ${check.message}`, added: username };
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

export type RunNowResult = { ok: boolean; message: string };

/** Run the Instagram part of the pipeline now (GitHub Actions), at most once per 10 minutes. */
export async function runInstagramNow(): Promise<RunNowResult> {
  await requireAuth();
  if (!canDispatch()) {
    return {
      ok: false,
      message:
        "Belum diaktifkan (GITHUB_DISPATCH_TOKEN belum diatur). Akun tetap diambil tiap pagi.",
    };
  }
  const { rows } = await db().execute(sql`
    select status, extract(epoch from now() - started_at)::int as age
    from pipeline_runs order by started_at desc limit 1`);
  const last = rows[0];
  if (last && (last.status === "running" || Number(last.age) < 600)) {
    return {
      ok: false,
      message: "Pipeline baru saja jalan atau sedang berjalan. Coba lagi beberapa menit lagi.",
    };
  }
  const r = await dispatchPipeline("instagram");
  return r.ok
    ? { ok: true, message: "Sedang diambil. Hasilnya muncul di Hari ini dalam 2–5 menit." }
    : { ok: false, message: r.message ?? "Gagal menjalankan pipeline." };
}
