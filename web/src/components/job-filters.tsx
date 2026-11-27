"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { countryLabel, sourceLabel } from "@/lib/format";

const select = "border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm";

type Props = {
  action: string;
  q: string;
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  country: string | null;
  sources: string[];
  countries: { country: string; n: number }[];
};

/**
 * Search plus a compact filter panel. A plain GET form (works without JS), applied on
 * change; active filters are listed as removable links so nothing hides behind the panel.
 */
export function JobFilters(p: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const params = (drop: string) => {
    const sp = new URLSearchParams();
    const all: Record<string, string> = {
      q: p.q,
      country: p.country ?? "",
      source: p.source ?? "",
      min: p.minScore ? String(p.minScore) : "",
      remote: p.remote ? "1" : "",
      paid: p.paid ? "1" : "",
    };
    for (const [k, v] of Object.entries(all)) if (v && k !== drop) sp.set(k, v);
    const s = sp.toString();
    return s ? `${p.action}?${s}` : p.action;
  };
  const active: [string, string][] = [
    ...(p.country ? [["country", countryLabel(p.country)] as [string, string]] : []),
    ...(p.remote ? [["remote", "remote"] as [string, string]] : []),
    ...(p.paid ? [["paid", "berbayar"] as [string, string]] : []),
    ...(p.minScore ? [["min", `skor ${p.minScore}+`] as [string, string]] : []),
    ...(p.source ? [["source", sourceLabel(p.source)] as [string, string]] : []),
  ];

  return (
    <form
      action={p.action}
      onChange={(e) => {
        const form = e.currentTarget;
        if ((e.target as HTMLElement).getAttribute("name") === "q") {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => form.requestSubmit(), 450);
        } else form.requestSubmit();
      }}
      className="space-y-2"
    >
      <div className="flex gap-2">
        <label className="border-input focus-within:border-foreground flex h-10 flex-1 items-center gap-2 rounded-md border px-3">
          <Search className="text-muted-foreground size-4 shrink-0" />
          <input
            type="search"
            name="q"
            defaultValue={p.q}
            placeholder="Cari posisi, perusahaan, skill"
            className="placeholder:text-muted-foreground w-full bg-transparent text-sm outline-none"
            aria-label="Cari lowongan"
          />
        </label>
        <details className="group relative">
          <summary className="border-input hover:border-foreground flex h-10 cursor-pointer list-none items-center gap-2 rounded-md border px-3 text-sm select-none">
            <SlidersHorizontal className="size-4" />
            <span className="hidden sm:inline">Filter</span>
            {active.length > 0 && <span className="font-mono text-xs">{active.length}</span>}
          </summary>
          <div className="bg-popover absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-lg border p-4 shadow-lg">
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground text-xs">Negara</span>
              <select name="country" defaultValue={p.country ?? ""} className={select}>
                <option value="">Semua</option>
                {p.countries.map((c) => (
                  <option key={c.country} value={c.country}>
                    {countryLabel(c.country)} ({c.n})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground text-xs">Skor minimal</span>
              <select name="min" defaultValue={String(p.minScore)} className={select}>
                {[0, 30, 50, 60, 70].map((v) => (
                  <option key={v} value={v}>
                    {v === 0 ? "Semua" : `${v}+`}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground text-xs">Sumber</span>
              <select name="source" defaultValue={p.source ?? ""} className={select}>
                <option value="">Semua</option>
                {p.sources.map((s) => (
                  <option key={s} value={s}>
                    {sourceLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-4 pt-1 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="remote"
                  value="1"
                  defaultChecked={p.remote}
                  className="size-4 accent-[var(--signal)]"
                />
                Remote
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="paid"
                  value="1"
                  defaultChecked={p.paid}
                  className="size-4 accent-[var(--signal)]"
                />
                Berbayar
              </label>
            </div>
            <noscript>
              <button type="submit" className="underline">
                Terapkan
              </button>
            </noscript>
          </div>
        </details>
      </div>
      {active.length > 0 && (
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {active.map(([key, label]) => (
            <Link key={key} href={params(key)} className="hover:text-foreground">
              {label} <span aria-hidden>×</span>
              <span className="sr-only"> hapus filter</span>
            </Link>
          ))}
          <Link
            href={p.q ? `${p.action}?q=${encodeURIComponent(p.q)}` : p.action}
            className="underline underline-offset-4"
          >
            hapus semua
          </Link>
        </p>
      )}
    </form>
  );
}
