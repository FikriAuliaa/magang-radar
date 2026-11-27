"use client";

import { Check } from "lucide-react";
import { type ReactNode, useActionState, useEffect } from "react";
import { toast } from "sonner";

import { type SettingsState, updateProfile } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { customKeywords, FIELDS } from "@/lib/fields";
import type { Profile } from "@/lib/types";

const WEIGHT_LABELS: [string, string][] = [
  ["skills", "Skill yang cocok (penuh di 3 skill)"],
  ["title_keywords", "Sesuai bidang yang kamu cari"],
  ["internship", "Lowongan magang"],
  ["location", "Lokasi cocok atau remote"],
  ["paid", "Berbayar"],
  ["freshness", "Masih baru (3 hari)"],
  ["deadline", "Deadline belum lewat"],
  ["excluded_penalty", "Penalti kata yang dikecualikan"],
];

export function SettingsCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="bg-card space-y-4 rounded-xl border p-5">
      <div className="space-y-1">
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function SettingsForm({
  profile,
  readOnly = false,
}: {
  profile: Profile;
  readOnly?: boolean;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateProfile, {});
  useEffect(() => {
    if (state.ok) toast.success(state.message);
    if (state.error) toast.error(state.error);
  }, [state]);
  const selected = new Set(profile.fields);
  const custom = customKeywords(profile.keywords, profile.fields);

  return (
    <form action={action} className="space-y-4">
      <SettingsCard
        title="Kamu cari magang apa?"
        hint="Pilih satu atau beberapa bidang. Lowongan yang judulnya sesuai akan naik ke atas."
      >
        <div className="flex flex-wrap gap-2">
          {FIELDS.map((f) => (
            <label
              key={f.id}
              className="border-input has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground group flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium select-none"
            >
              <input
                type="checkbox"
                name="fields"
                value={f.id}
                defaultChecked={selected.has(f.id)}
                disabled={readOnly}
                className="sr-only"
              />
              <Check className="hidden size-3.5 group-has-[:checked]:block" />
              {f.label}
            </label>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="custom_keywords">Posisi atau kata kunci lain</Label>
          <Input
            id="custom_keywords"
            name="custom_keywords"
            defaultValue={custom.join(", ")}
            placeholder="mis. game developer, supply chain, penerjemah"
            disabled={readOnly}
          />
          <p className="text-muted-foreground text-xs">
            Pisahkan dengan koma. Dicocokkan per kata utuh di judul lowongan.
          </p>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Skill dan lokasi"
        hint="Skill yang cocok dengan lowongan adalah penentu skor terbesar."
      >
        <div className="space-y-1.5">
          <Label htmlFor="skills">Skill kamu</Label>
          <Textarea
            id="skills"
            name="skills"
            defaultValue={profile.skills.join(", ")}
            rows={3}
            disabled={readOnly}
          />
          <p className="text-muted-foreground text-xs">
            Pisahkan dengan koma. Nama alternatif disamakan otomatis, mis. postgres jadi PostgreSQL.
            Bisa diisi otomatis dari CV di atas.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="locations">Lokasi yang kamu mau</Label>
          <Input
            id="locations"
            name="locations"
            defaultValue={profile.locations.join(", ")}
            disabled={readOnly}
          />
          <p className="text-muted-foreground text-xs">
            Lowongan dengan lokasi ini atau yang remote dapat poin tambahan.
          </p>
        </div>
      </SettingsCard>

      <details className="bg-card group rounded-xl border p-5">
        <summary className="cursor-pointer font-semibold">
          Lanjutan: kata yang dikecualikan dan bobot skor
        </summary>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="excluded_keywords">Kata yang dikecualikan</Label>
            <Input
              id="excluded_keywords"
              name="excluded_keywords"
              defaultValue={profile.excludedKeywords.join(", ")}
              disabled={readOnly}
            />
            <p className="text-muted-foreground text-xs">
              Lowongan dengan kata ini di judulnya disaring dan diberi penalti.
            </p>
          </div>
          <div className="divide-y rounded-lg border">
            {WEIGHT_LABELS.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 px-3 py-2">
                <Label htmlFor={`w_${key}`} className="font-normal">
                  {label}
                </Label>
                <Input
                  id={`w_${key}`}
                  name={`w_${key}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={profile.weights[key] ?? 0}
                  className="h-8 w-16 text-right tabular-nums"
                  disabled={readOnly}
                />
              </div>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">
            Angka bulat 0–100. Supaya skor maksimal 100, jumlah bobot selain penalti sebaiknya 100.
          </p>
        </div>
      </details>

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan perubahan"}
          </Button>
          <p className="text-muted-foreground text-xs">
            Semua lowongan yang belum kamu tinjau akan dinilai ulang.
          </p>
        </div>
      )}
    </form>
  );
}
