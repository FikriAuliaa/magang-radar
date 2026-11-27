"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { type SettingsState, updateProfile } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Profile } from "@/lib/types";

const WEIGHT_LABELS: [string, string][] = [
  ["skills", "Skill cocok (penuh jika ≥ 3)"],
  ["title_keywords", "Kata kunci di judul"],
  ["internship", "Lowongan magang"],
  ["location", "Lokasi cocok / remote"],
  ["paid", "Berbayar"],
  ["freshness", "Baru (≤ 3 hari)"],
  ["deadline", "Deadline masih berlaku"],
  ["excluded_penalty", "Penalti kata kunci dikecualikan"],
];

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
    <form action={action} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Profil</CardTitle>
          <CardDescription>
            Dipakai untuk menilai kecocokan setiap lowongan. Pisahkan dengan koma.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {listField(
            "skills",
            "Skill",
            profile.skills,
            "Alias dinormalisasi otomatis, mis. postgres → PostgreSQL.",
          )}
          {listField(
            "keywords",
            "Kata kunci judul",
            profile.keywords,
            "Dicocokkan per kata utuh di judul lowongan.",
          )}
          {listField(
            "excluded_keywords",
            "Kata kunci dikecualikan",
            profile.excludedKeywords,
            "Judul yang mengandung kata ini disaring dan diberi penalti.",
          )}
          {listField(
            "locations",
            "Lokasi",
            profile.locations,
            "Cocok jika lokasi lowongan mengandung salah satunya.",
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Bobot skor</CardTitle>
          <CardDescription>Bilangan bulat 0–100. Total bobot positif idealnya 100.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {WEIGHT_LABELS.map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <Label htmlFor={`w_${key}`} className="font-normal">
                {label}
              </Label>
              <Input
                id={`w_${key}`}
                name={`w_${key}`}
                type="number"
                min={0}
                max={100}
                step={1}
                defaultValue={profile.weights[key] ?? 0}
                className="w-20 text-right"
                disabled={readOnly}
              />
            </div>
          ))}
        </CardContent>
      </Card>
      {!readOnly && (
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan & nilai ulang"}
        </Button>
      )}
    </form>
  );
}
