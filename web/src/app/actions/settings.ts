"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAuth } from "@/lib/auth";
import { saveProfileAndRescore } from "@/lib/profile-store";
import { DEFAULT_WEIGHTS, type ScoreWeights } from "@/lib/score";

export type SettingsState = { ok?: boolean; message?: string; error?: string };

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

const Weight = z
  .string()
  .trim()
  .regex(/^\d{1,3}$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(100));

export async function updateProfile(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAuth();
  const weights = {} as ScoreWeights;
  for (const key of Object.keys(DEFAULT_WEIGHTS) as (keyof ScoreWeights)[]) {
    const parsed = Weight.safeParse(formData.get(`w_${key}`) ?? "");
    if (!parsed.success) return { error: `Bobot "${key}" harus angka bulat 0–100.` };
    weights[key] = parsed.data;
  }
  const fields = formData.getAll("fields").map(String);
  const customKeywords = list(formData.get("custom_keywords"));
  if (!fields.length && !customKeywords.length) {
    return { error: "Pilih minimal satu bidang atau tulis posisi yang kamu cari." };
  }
  const n = await saveProfileAndRescore({
    fields,
    customKeywords,
    skills: list(formData.get("skills")),
    excludedKeywords: list(formData.get("excluded_keywords")),
    locations: list(formData.get("locations")),
    weights,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Tersimpan. ${n} lowongan dinilai ulang.` };
}
