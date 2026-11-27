"use client";

import { type ReactNode, useActionState, useEffect } from "react";
import { toast } from "sonner";

import { type SettingsState, updateProfile } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Profile } from "@/lib/types";

const WEIGHT_LABELS: [string, string][] = [
  ["skills", "Skill yang cocok (penuh di 3 skill)"],
  ["title_keywords", "Kata kunci di judul"],
  ["internship", "Lowongan magang"],
  ["location", "Lokasi cocok atau remote"],
  ["paid", "Berbayar"],
  ["freshness", "Masih baru (3 hari)"],
  ["deadline", "Deadline belum lewat"],
  ["excluded_penalty", "Penalti kata yang dikecualikan"],
];

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t pt-6 md:grid-cols-[14rem_1fr] md:gap-8">
      <div className="space-y-1">
        <h2 className="font-medium">{title}</h2>
        <p className="text-muted-foreground text-sm">{hint}</p>
      </div>
      <div className="space-y-4">{children}</div>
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

  const listField = (name: string, label: string, values: string[], help: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Textarea
        id={name}
        name={name}
        defaultValue={values.join(", ")}
        rows={2}
        disabled={readOnly}
      />
      <p className="text-muted-foreground text-xs">{help}</p>
    </div>
  );

  return (
    <form action={action} className="space-y-6">
      <Section
        title="Profil"
        hint="Dipakai untuk menilai seberapa cocok tiap lowongan. Pisahkan dengan koma."
      >
        {listField(
          "skills",
          "Skill",
          profile.skills,
          "Nama alternatif disamakan otomatis, misalnya postgres jadi PostgreSQL.",
        )}
        {listField(
          "keywords",
          "Kata kunci judul",
          profile.keywords,
          "Dicocokkan per kata utuh di judul lowongan.",
        )}
        {listField(
          "excluded_keywords",
          "Kata yang dikecualikan",
          profile.excludedKeywords,
          "Lowongan dengan kata ini di judulnya disaring dan diberi penalti.",
        )}
        {listField(
          "locations",
          "Lokasi",
          profile.locations,
          "Cocok kalau lokasi lowongan mengandung salah satunya.",
        )}
      </Section>
      <Section
        title="Bobot skor"
        hint="Angka bulat 0–100. Supaya skor maksimal 100, jumlah bobot selain penalti sebaiknya 100."
      >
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
      </Section>
      {!readOnly && (
        <div className="flex items-center gap-3 border-t pt-6">
          <Button type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan perubahan"}
          </Button>
          <p className="text-muted-foreground text-xs">
            Semua lowongan yang belum ditinjau akan dinilai ulang.
          </p>
        </div>
      )}
    </form>
  );
}
