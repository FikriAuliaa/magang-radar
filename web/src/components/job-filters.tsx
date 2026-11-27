"use client";

import { countryLabel, sourceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const field =
  "h-8 rounded-full border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

/**
 * GET form that applies itself on every change (no "apply" button); still works without JS
 * via the hidden submit button. Filters live in the URL, so they survive reloads and sharing.
 */
export function JobFilters({
  action,
  minScore,
  remote,
  paid,
  source,
  country,
  sources,
  countries,
}: {
  action: string;
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  country: string | null;
  sources: string[];
  countries: { country: string; n: number }[];
}) {
  return (
    <form
      action={action}
      onChange={(e) => e.currentTarget.requestSubmit()}
      className="flex flex-wrap gap-2"
    >
      <select name="country" defaultValue={country ?? ""} className={field} aria-label="Negara">
        <option value="">Semua negara</option>
        {countries.map((c) => (
          <option key={c.country} value={c.country}>
            {countryLabel(c.country)} ({c.n})
          </option>
        ))}
      </select>
      <select
        name="min"
        defaultValue={String(minScore)}
        className={field}
        aria-label="Skor minimal"
      >
        <option value="0">Semua skor</option>
        {[30, 50, 60, 70].map((v) => (
          <option key={v} value={v}>
            Skor {v}+
          </option>
        ))}
      </select>
      <select name="source" defaultValue={source ?? ""} className={field} aria-label="Sumber">
        <option value="">Semua sumber</option>
        {sources.map((s) => (
          <option key={s} value={s}>
            {sourceLabel(s)}
          </option>
        ))}
      </select>
      {(
        [
          ["remote", "Remote", remote],
          ["paid", "Berbayar", paid],
        ] as const
      ).map(([name, label, on]) => (
        <label
          key={name}
          className={cn(
            field,
            "has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:text-accent-foreground flex cursor-pointer items-center select-none",
          )}
        >
          <input type="checkbox" name={name} value="1" defaultChecked={on} className="sr-only" />
          {label}
        </label>
      ))}
      <noscript>
        <button type="submit" className={field}>
          Terapkan
        </button>
      </noscript>
    </form>
  );
}
