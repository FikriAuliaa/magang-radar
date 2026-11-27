"use client";

import { Search } from "lucide-react";
import { useRef } from "react";

import { countryLabel, sourceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const pill =
  "h-9 rounded-full border border-input bg-card px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

/**
 * GET form that applies itself on change (search applies on Enter or after a pause); works
 * without JS through the hidden submit button. Filters live in the URL.
 */
export function JobFilters({
  action,
  q,
  minScore,
  remote,
  paid,
  source,
  country,
  sources,
  countries,
}: {
  action: string;
  q: string;
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  country: string | null;
  sources: string[];
  countries: { country: string; n: number }[];
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <form
      action={action}
      className="space-y-3"
      onChange={(e) => {
        const form = e.currentTarget;
        if ((e.target as HTMLElement).getAttribute("name") === "q") {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => form.requestSubmit(), 500);
        } else {
          form.requestSubmit();
        }
      }}
    >
      <label className="bg-card border-input focus-within:ring-ring/40 flex h-11 items-center gap-2 rounded-full border px-4 focus-within:ring-3">
        <Search className="text-muted-foreground size-4 shrink-0" />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Cari posisi, perusahaan, atau skill"
          className="placeholder:text-muted-foreground w-full bg-transparent text-sm outline-none"
          aria-label="Cari lowongan"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <select name="country" defaultValue={country ?? ""} className={pill} aria-label="Negara">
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
          className={pill}
          aria-label="Skor minimal"
        >
          <option value="0">Semua skor</option>
          {[30, 50, 60, 70].map((v) => (
            <option key={v} value={v}>
              Skor {v}+
            </option>
          ))}
        </select>
        <select name="source" defaultValue={source ?? ""} className={pill} aria-label="Sumber">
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
              pill,
              "has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground flex cursor-pointer items-center font-medium select-none",
            )}
          >
            <input type="checkbox" name={name} value="1" defaultChecked={on} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      <noscript>
        <button type="submit" className={pill}>
          Terapkan
        </button>
      </noscript>
    </form>
  );
}
