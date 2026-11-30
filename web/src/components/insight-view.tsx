import type { ReactNode } from "react";

import type { InsightData } from "@/lib/types";
import { RunColumns, SkillBars, WeeklyColumns } from "./insight-charts";

/** Each section leads with its finding as a sentence; the chart is the evidence. */
function Section({
  label,
  finding,
  children,
}: {
  label: string;
  finding: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="space-y-3 border-t pt-6">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <h2 className="text-lg leading-snug font-medium">{finding}</h2>
      {children}
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="text-sm">
      <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
        Lihat angkanya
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
        <tbody className="font-mono text-[13px] tabular-nums">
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
const dt = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));

/** Insight page body, shared by /insight and /demo/insight. */
export function InsightView({ data }: { data: InsightData }) {
  const f = data.funnel;
  const top = data.topSkills[0];
  const okRuns = data.runs.filter((r) => r.status === "success").length;
  const week = data.weekly.at(-1);
  const prev = data.weekly.at(-2);
  const company = data.companies[0];

  return (
    <div className="max-w-3xl space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Insight</h1>
        <p className="text-muted-foreground text-sm">
          Dari <span className="font-mono">{data.jobsInWindow}</span> lowongan dalam{" "}
          {data.windowDays} hari terakhir.
        </p>
      </header>

      <Section
        label="Skill"
        finding={
          top
            ? `${top.skill} paling sering diminta: ${top.count} lowongan.`
            : "Belum ada data skill."
        }
      >
        {data.topSkills.length > 0 && (
          <>
            <SkillBars data={data.topSkills} />
            <DataTable
              head={["Skill", "Lowongan", "Di profilmu"]}
              rows={data.topSkills.map((s) => [s.skill, s.count, s.inProfile ? "ya" : "belum"])}
            />
          </>
        )}
      </Section>

      <Section
        label="Yang perlu dipelajari"
        finding={
          data.gaps.length
            ? `${data.gaps[0].skill} sering muncul tapi belum ada di profilmu.`
            : "Profilmu sudah mencakup skill yang paling dicari."
        }
      >
        {data.gaps.length > 1 && (
          <p className="text-sm">
            <span className="text-muted-foreground">Lainnya: </span>
            {data.gaps.slice(1).map((g, i) => (
              <span key={g.skill}>
                {i > 0 && ", "}
                {g.skill} <span className="text-muted-foreground font-mono text-xs">{g.count}</span>
              </span>
            ))}
          </p>
        )}
      </Section>

      <Section
        label="Per minggu"
        finding={
          week
            ? `${week.count} lowongan baru minggu ini${prev ? (week.count >= prev.count ? `, naik dari ${prev.count}.` : `, turun dari ${prev.count}.`) : "."}`
            : "Belum ada data."
        }
      >
        {data.weekly.length > 1 && <WeeklyColumns data={data.weekly} />}
      </Section>

      <Section
        label="Perusahaan"
        finding={
          company
            ? `${company.company} paling banyak membuka lowongan (${company.count}).`
            : "Belum ada data."
        }
      >
        <ol className="space-y-1 text-sm">
          {data.companies.slice(1).map((c) => (
            <li key={c.company} className="flex justify-between gap-3">
              <span className="truncate">{c.company}</span>
              <span className="text-muted-foreground font-mono">{c.count}</span>
            </li>
          ))}
        </ol>
      </Section>

      {data.instagramAccounts.length > 0 && (
        <Section
          label="Instagram"
          finding={`@${data.instagramAccounts[0].account} paling berguna: ${data.instagramAccounts[0].count} lowongan.`}
        >
          <ol className="space-y-1 text-sm">
            {data.instagramAccounts.map((a) => (
              <li key={a.account} className="flex justify-between gap-3">
                <span className="truncate">@{a.account}</span>
                <span className="text-muted-foreground font-mono">{a.count}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section
        label="Lamaran"
        finding={
          f.saved
            ? `Dari ${f.saved} lowongan yang kamu simpan, ${f.applied} sudah dilamar${f.applied ? ` dan ${pct(f.responded, f.applied)} dibalas` : ""}.`
            : "Belum ada lowongan yang kamu simpan."
        }
      >
        <dl className="grid grid-cols-5 gap-2 text-center">
          {(
            [
              ["Disimpan", f.saved],
              ["Dilamar", f.applied],
              ["Interview", f.interview],
              ["Offer", f.offer],
              ["Ditolak", f.rejected],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="border-t pt-2">
              <dd className="font-mono text-xl">{n}</dd>
              <dt className="text-muted-foreground text-xs">{label}</dt>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        label="Pipeline"
        finding={
          data.runs.length
            ? `${okRuns} dari ${data.runs.length} pengecekan terakhir berjalan lancar.`
            : "Pipeline belum pernah jalan."
        }
      >
        {data.runs.length > 0 && (
          <>
            <RunColumns data={data.runs} />
            <p className="text-muted-foreground text-xs">
              Tinggi batang = lowongan baru. Warna: hijau lancar, kuning sebagian sumber gagal,
              merah gagal.
            </p>
            <DataTable
              head={["Waktu", "Status", "Baru", "Durasi"]}
              rows={[...data.runs]
                .reverse()
                .map((r) => [
                  dt(r.startedAt),
                  { success: "lancar", partial: "sebagian", failed: "gagal", running: "berjalan" }[
                    r.status
                  ],
                  r.jobsNew,
                  r.durationSec != null
                    ? `${Math.max(1, Math.round(r.durationSec / 60))} mnt`
                    : "–",
                ])}
            />
          </>
        )}
      </Section>
    </div>
  );
}
