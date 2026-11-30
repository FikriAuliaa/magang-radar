import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  cleanTitle,
  countryLabel,
  formatDate,
  formatDateTime,
  shortPlace,
  sourceLabel,
  STAGE_LABELS,
  WORK_TYPE_LABELS,
} from "@/lib/format";
import type { ScoreBreakdown } from "@/lib/score";
import type { JobDetail } from "@/lib/types";
import { JobMeta, SkillList } from "./job-meta";
import { Score } from "./score";

const quote = (xs: string[]) => xs.map((x) => `“${x}”`).join(", ");

/** Each score component as a sentence a person would say. */
function reasons(b: ScoreBreakdown): { points: number; max: number; text: string }[] {
  const c = b.components;
  const n = c.skills.matched?.length ?? 0;
  return [
    {
      ...c.skills,
      text: n
        ? `${n} skill cocok: ${c.skills.matched!.join(", ")}`
        : "tidak ada skill yang cocok dengan profilmu",
    },
    {
      ...c.title_keywords,
      text: c.title_keywords.matched?.length
        ? `judul memuat ${quote(c.title_keywords.matched)}`
        : "judulnya tidak memuat kata kunci bidangmu",
    },
    { ...c.internship, text: c.internship.points ? "lowongan magang" : "bukan lowongan magang" },
    {
      ...c.location,
      text: c.location.points ? "lokasinya cocok atau bisa remote" : "di luar lokasi pilihanmu",
    },
    { ...c.paid, text: c.paid.points ? "berbayar" : "tidak disebut berbayar" },
    {
      ...c.freshness,
      text: c.freshness.points ? "diposting 3 hari terakhir" : "diposting lebih dari 3 hari lalu",
    },
    {
      ...c.deadline,
      text: c.deadline.points ? "deadline belum lewat" : "tidak ada deadline yang disebut",
    },
  ].map(({ points, max, text }) => ({ points, max, text }));
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-6">
      <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function JobDetailView({
  job,
  backHref,
  actions,
  trackerHref = "/tracker",
}: {
  job: JobDetail;
  backHref: string;
  actions?: ReactNode;
  trackerHref?: string;
}) {
  const b = job.scoreBreakdown;
  const facts: [string, ReactNode][] = [
    ["Lokasi", job.location ?? "tidak disebut"],
    ["Negara", job.country ? countryLabel(job.country) : "tidak diketahui"],
    ["Jenis", WORK_TYPE_LABELS[job.workType]],
    ["Durasi", job.durationMonths ? `${job.durationMonths} bulan` : "tidak disebut"],
    ["Deadline", job.deadline ? formatDate(job.deadline) : "tidak disebut"],
    ["Diposting", job.postedAt ? formatDateTime(job.postedAt) : "tidak diketahui"],
  ];
  const sources = [...new Set(job.sourceLinks.map((s) => sourceLabel(s.source)))];
  const place = shortPlace(job.location);
  return (
    <article className="max-w-2xl space-y-6">
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Kembali
      </Link>

      <header className="space-y-2">
        <p className="text-muted-foreground text-sm">
          {job.company ?? "Perusahaan tidak disebut"}
          {place && ` · ${place}`}
        </p>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
          {cleanTitle(job.title)}
        </h1>
        <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
          <span className="text-muted-foreground">
            skor <Score value={job.score} className="text-base" />
          </span>
          <JobMeta job={job} />
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        {actions}
        {job.application && (
          <Link href={trackerHref} className="text-sm underline underline-offset-4">
            Di Tracker: {STAGE_LABELS[job.application.stage]}
          </Link>
        )}
      </div>

      {job.summary && (
        <Block title="Ringkasan">
          <p className="text-[15px] leading-relaxed">{job.summary}</p>
        </Block>
      )}

      {b && (
        <Block title={`Kenapa skornya ${Math.round(job.score)}`}>
          <table className="w-full text-sm">
            <tbody>
              {reasons(b).map((r) => (
                <tr key={r.text} className="align-baseline">
                  <td
                    className={`w-14 py-1 pr-3 text-right font-mono tabular-nums ${r.points ? "" : "text-muted-foreground"}`}
                  >
                    +{r.points}
                  </td>
                  <td className={`py-1 ${r.points ? "" : "text-muted-foreground"}`}>{r.text}</td>
                </tr>
              ))}
              {b.penalties.excluded_keywords.length > 0 && (
                <tr className="text-signal-ink align-baseline">
                  <td className="py-1 pr-3 text-right font-mono">−{b.penalties.excluded_points}</td>
                  <td className="py-1">
                    judul memuat kata yang kamu kecualikan: {quote(b.penalties.excluded_keywords)}
                  </td>
                </tr>
              )}
              {b.penalties.expired && (
                <tr className="text-signal-ink">
                  <td className="py-1 pr-3 text-right font-mono">0</td>
                  <td className="py-1">deadline sudah lewat</td>
                </tr>
              )}
            </tbody>
          </table>
        </Block>
      )}

      {job.skills.length > 0 && (
        <Block title="Skill yang diminta">
          <SkillList skills={job.skills} matched={job.matchedSkills} />
        </Block>
      )}

      <Block title="Detail">
        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-1.5 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Block>

      <Block title="Sumber">
        <p className="text-sm">
          Ditemukan lewat {sources.join(" dan ")}
          {job.sourceLinks.length > 1 && ` (${job.sourceLinks.length} kali)`}, pertama kali{" "}
          {formatDateTime(job.firstSeenAt)}.
        </p>
        <ul className="space-y-1 text-sm">
          {job.sourceLinks
            .filter((s, i, all) => s.url && all.findIndex((o) => o.url === s.url) === i)
            .map((s, i) => (
              <li key={i}>
                <a
                  href={s.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 underline underline-offset-4"
                >
                  Buka di {sourceLabel(s.source)}
                  {s.account && ` (@${s.account})`} <ArrowUpRight className="size-3.5" />
                </a>
              </li>
            ))}
        </ul>
      </Block>
    </article>
  );
}
