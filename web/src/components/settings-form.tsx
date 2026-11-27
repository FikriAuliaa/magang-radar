"use client";

import { type ReactNode, useActionState, useEffect } from "react";
import { toast } from "sonner";

import { type SettingsState, updateProfile } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { customKeywords, FIELDS } from "@/lib/fields";
import type { Profile } from "@/lib/types";

const WEIGHT_LABELS: [string, string][] = [
  ["skills", "Skill cocok"],
  ["title_keywords", "Sesuai bidang"],
  ["internship", "Lowongan magang"],
  ["location", "Lokasi atau remote"],
  ["paid", "Berbayar"],
  ["freshness", "Masih baru"],
  ["deadline", "Ada deadline"],
  ["excluded_penalty", "Penalti kata terlarang"],
];

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 border-t py-6 md:grid-cols-[13rem_1fr] md:gap-10">
      <div>
        <h2 className="font-medium">{title}</h2>
        {aside && <p className="text-muted-foreground mt-1 text-sm">{aside}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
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
    if (state.ok) toast(state.message);
    if (state.error) toast.error(state.error);
  }, [state]);
  const selected = new Set(profile.fields);

  return (
    <form action={action}>
      <Section title="Yang kamu cari" aside="Lowongan dengan judul yang sesuai naik ke atas.">
        <fieldset className="grid gap-x-6 gap-y-2 sm:grid-cols-2" disabled={readOnly}>
          <legend className="sr-only">Bidang</legend>
          {FIELDS.map((f) => (
            <label key={f.id} className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                name="fields"
                value={f.id}
                defaultChecked={selected.has(f.id)}
                className="size-4 accent-[var(--signal)]"
              />
              {f.label}
            </label>
          ))}
        </fieldset>
        <Field label="Posisi lain" htmlFor="custom_keywords">
          <Input
            id="custom_keywords"
            name="custom_keywords"
            defaultValue={customKeywords(profile.keywords, profile.fields).join(", ")}
            placeholder="game developer, supply chain"
            disabled={readOnly}
          />
        </Field>
      </Section>

      <Section title="Tentang kamu" aside="Skill yang cocok adalah penentu skor terbesar.">
        <Field label="Skill" htmlFor="skills">
          <Textarea
            id="skills"
            name="skills"
            defaultValue={profile.skills.join(", ")}
            rows={3}
            disabled={readOnly}
          />
        </Field>
        <Field label="Lokasi" htmlFor="locations">
          <Input
            id="locations"
            name="locations"
            defaultValue={profile.locations.join(", ")}
            disabled={readOnly}
          />
        </Field>
      </Section>

      <Section title="Saring" aside="Judul yang memuat kata ini disembunyikan.">
        <Field label="Kata yang dikecualikan" htmlFor="excluded_keywords">
          <Input
            id="excluded_keywords"
            name="excluded_keywords"
            defaultValue={profile.excludedKeywords.join(", ")}
            disabled={readOnly}
          />
        </Field>
        <details>
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-sm">
            Atur bobot skor
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
            {WEIGHT_LABELS.map(([key, label]) => (
              <label key={key} className="space-y-1 text-xs">
                <span className="text-muted-foreground block">{label}</span>
                <Input
                  name={`w_${key}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={profile.weights[key] ?? 0}
                  className="h-8 font-mono tabular-nums"
                  disabled={readOnly}
                />
              </label>
            ))}
          </div>
        </details>
      </Section>

      {!readOnly && (
        <div className="border-t pt-6">
          <Button type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      )}
    </form>
  );
}
