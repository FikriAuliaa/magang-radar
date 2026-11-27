import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";

import type { InsightData } from "@/lib/types";
import { RunColumns, SkillBars, WeeklyColumns } from "./insight-charts";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="bg-card space-y-3 rounded-xl border p-5">
      <div className="space-y-0.5">
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-muted-foreground text-xs">{sub}</p>}
    </div>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="text-sm">
      <summary className="text-muted-foreground cursor-pointer text-xs">
        Lihat sebagai tabel
      </summary>
      <table className="mt-2 w-full text-left">
        <thead className="text-muted-foreground text-xs">
          <tr>
            {head.map((h) => (
              <th key={h} className="py-1 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((c, j) => (
                <td key={j} className="py-1">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

/** Insight page body, shared by /insight and /demo/insight. */
export function InsightView({ data }: { data: InsightData }) {
  const f = data.funnel;
  const okRuns = data.runs.filter((r) => r.status === "success").length;
  return (
    <div className="space-y-4">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Insight</h1>
        <p className="text-muted-foreground text-sm">
          Dari {data.jobsInWindow} lowongan yang masuk {data.windowDays} hari terakhir.
        </p>
      </header>

      <Section
        title="Skill yang paling sering diminta"
        hint={`${data.windowDays} hari terakhir, jumlah lowongan per skill.`}
      >
        {data.topSkills.length ? (
          <>
            <SkillBars data={data.topSkills} />
            <DataTable
              head={["Skill", "Lowongan", "Di profilmu"]}
              rows={data.topSkills.map((s) => [s.skill, s.count, s.inProfile ? "Ya" : "Belum"])}
            />
          </>
        ) : (
          <p className="text-muted-foreground text-sm">Belum ada data skill.</p>
        )}
      </Section>

      <Section
        title="Skill yang perlu kamu pelajari"
        hint="Sering diminta, tapi belum ada di profilmu."
      >
        {data.gaps.length ? (
          <ul className="divide-y rounded-lg border text-sm">
            {data.gaps.map((g) => (
              <li key={g.skill} className="flex justify-between px-3 py-2">
                <span>{g.skill}</span>
                <span className="text-muted-foreground tabular-nums">{g.count} lowongan</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">
            Profilmu sudah mencakup skill yang paling dicari.
          </p>
        )}
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Lowongan baru per minggu">
          {data.weekly.length ? (
            <WeeklyColumns data={data.weekly} />
          ) : (
            <p className="text-muted-foreground text-sm">Belum ada data.</p>
          )}
        </Section>
        <Section title="Perusahaan paling aktif" hint={`${data.windowDays} hari terakhir.`}>
          <ul className="space-y-1.5 text-sm">
            {data.companies.map((c) => (
              <li key={c.company} className="flex justify-between gap-3">
                <span className="truncate">{c.company}</span>
                <span className="text-muted-foreground tabular-nums">{c.count}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Perjalanan lamaran" hint="Berapa lamaran yang sampai di tiap tahap.">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Stat label="Disimpan" value={f.saved} />
          <Stat
            label="Dilamar"
            value={f.applied}
            sub={pct(f.applied, f.saved) + " dari disimpan"}
          />
          <Stat
            label="Interview"
            value={f.interview}
            sub={pct(f.interview, f.applied) + " dari dilamar"}
          />
          <Stat label="Offer" value={f.offer} sub={pct(f.offer, f.applied) + " dari dilamar"} />
          <Stat
            label="Tingkat respons"
            value={pct(f.responded, f.applied)}
            sub="dilamar yang dibalas"
          />
        </div>
      </Section>

      <Section
        title="Riwayat pipeline"
        hint={`${okRuns} dari ${data.runs.length} run terakhir sukses. Tinggi batang = lowongan baru.`}
      >
        {data.runs.length ? (
          <>
            <ul
              className="text-muted-foreground flex flex-wrap gap-4 text-xs"
              aria-label="Keterangan"
            >
              <li className="flex items-center gap-1.5">
                <CircleCheck className="text-status-good size-3.5" /> Sukses
              </li>
              <li className="flex items-center gap-1.5">
                <CircleAlert className="text-status-warning size-3.5" /> Sebagian sumber gagal
              </li>
              <li className="flex items-center gap-1.5">
                <CircleX className="text-status-critical size-3.5" /> Gagal
              </li>
            </ul>
            <RunColumns data={data.runs} />
            <DataTable
              head={["Waktu", "Status", "Baru", "Durasi"]}
              rows={[...data.runs].reverse().map((r) => [
                new Intl.DateTimeFormat("id-ID", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Jakarta",
                }).format(new Date(r.startedAt)),
                { success: "Sukses", partial: "Sebagian", failed: "Gagal", running: "Berjalan" }[
                  r.status
                ],
                r.jobsNew,
                r.durationSec != null ? `${Math.max(1, Math.round(r.durationSec / 60))} mnt` : "–",
              ])}
            />
          </>
        ) : (
          <p className="text-muted-foreground text-sm">Pipeline belum pernah jalan.</p>
        )}
      </Section>
    </div>
  );
}
