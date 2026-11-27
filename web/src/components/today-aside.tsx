import Link from "next/link";

import { FIELDS } from "@/lib/fields";
import { STAGE_LABELS } from "@/lib/format";
import { STAGES } from "@/lib/types";

/** Desktop side column: what you're tracking, what you're searching for, and shortcuts. */
export function TodayAside({
  stages,
  fields,
  base,
  interactive,
}: {
  stages: Record<string, number>;
  fields: string[];
  base: string;
  interactive: boolean;
}) {
  const labels = fields
    .map((id) => FIELDS.find((f) => f.id === id)?.label)
    .filter(Boolean) as string[];
  const tracked = STAGES.reduce((n, s) => n + (stages[s] ?? 0), 0);
  return (
    <aside className="hidden space-y-8 text-sm lg:block">
      <section className="space-y-2">
        <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Tracker
        </h2>
        {tracked ? (
          <dl className="space-y-1">
            {STAGES.map((s) => (
              <div key={s} className="flex justify-between">
                <dt className="text-muted-foreground">{STAGE_LABELS[s]}</dt>
                <dd className="font-mono">{stages[s] ?? 0}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground">Belum ada yang disimpan.</p>
        )}
        <Link href={`${base}/tracker`} className="inline-block underline underline-offset-4">
          Buka Tracker
        </Link>
      </section>
      <section className="space-y-2">
        <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Kamu mencari
        </h2>
        <p>{labels.length ? labels.join(", ") : "Belum memilih bidang."}</p>
        <Link href={`${base}/settings`} className="inline-block underline underline-offset-4">
          Ubah
        </Link>
      </section>
      <section className="space-y-2">
        <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Pintasan
        </h2>
        <dl className="text-muted-foreground grid grid-cols-[3.5rem_1fr] gap-y-1">
          {[
            ["j / k", "pindah"],
            ["enter", "detail"],
            ["o", "buka lowongan"],
            ...(interactive
              ? [
                  ["s", "simpan"],
                  ["x", "lewati"],
                ]
              : []),
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-foreground font-mono">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </aside>
  );
}
