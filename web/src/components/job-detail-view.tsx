import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  countryLabel,
  formatDate,
  formatDateTime,
  sourceLabel,
  STAGE_LABELS,
  WORK_TYPE_LABELS,
} from "@/lib/format";
import type { JobDetail } from "@/lib/types";
import { JobMeta, SkillList } from "./job-meta";
import { Score } from "./score";

const COMPONENT_LABELS: Record<string, string> = {
  skills: "Skill yang cocok",
  title_keywords: "Kata kunci di judul",
  internship: "Lowongan magang",
  location: "Lokasi cocok atau remote",
  paid: "Berbayar",
  freshness: "Masih baru (3 hari)",
  deadline: "Deadline belum lewat",
};

const yesNo = (v: boolean | null) => (v === null ? "Tidak disebut" : v ? "Ya" : "Tidak");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-5">
      <h2 className="text-muted-foreground text-sm font-medium">{title}</h2>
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
  const fields: [string, ReactNode][] = [
    ["Perusahaan", job.company ?? "Tidak disebut"],
    ["Lokasi", job.location ?? "Tidak disebut"],
    ["Negara", job.country ? countryLabel(job.country) : "Tidak diketahui"],
    ["Remote", yesNo(job.isRemote)],
    ["Jenis", WORK_TYPE_LABELS[job.workType]],
    ["Berbayar", yesNo(job.isPaid)],
    ["Durasi", job.durationMonths ? `${job.durationMonths} bulan` : "Tidak disebut"],
    ["Deadline", job.deadline ? formatDate(job.deadline) : "Tidak disebut"],
    ["Diposting", job.postedAt ? formatDateTime(job.postedAt) : "Tidak diketahui"],
    ["Pertama terlihat", formatDateTime(job.firstSeenAt)],
  ];
  return (
    <article className="max-w-2xl space-y-6">
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Kembali
      </Link>

      <header className="flex items-start gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight">{job.title}</h1>
          <p className="text-muted-foreground">
            {[job.company, job.location].filter(Boolean).join(" · ")}
          </p>
          <JobMeta job={job} className="text-sm" />
        </div>
        <div className="text-right">
          <Score value={job.score} className="text-3xl" />
          <p className="text-muted-foreground text-xs">dari 100</p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        {actions}
        {job.application && (
          <Link
            href={trackerHref}
            className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          >
            Di Tracker: {STAGE_LABELS[job.application.stage]}
          </Link>
        )}
      </div>

      {job.summary && (
        <Section title="Ringkasan">
          <p className="leading-relaxed">{job.summary}</p>
          <SkillList skills={job.skills} matched={job.matchedSkills} max={20} />
        </Section>
      )}

      <Section title="Detail">
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2 text-sm">
          {fields.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {!job.summary && <SkillList skills={job.skills} matched={job.matchedSkills} max={20} />}
      </Section>

      <Section title="Kenapa skornya segini">
        {b ? (
          <div className="space-y-2.5 text-sm">
            {(Object.keys(COMPONENT_LABELS) as (keyof typeof b.components)[])
              .map((key) => [key, b.components[key]] as const)
              .filter(([, c]) => c)
              .map(([key, c]) => (
                <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
                  <span>
                    {COMPONENT_LABELS[key] ?? key}
                    {c.matched && c.matched.length > 0 && (
                      <span className="text-muted-foreground"> · {c.matched.join(", ")}</span>
                    )}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {c.points}/{c.max}
                  </span>
                  <div className="bg-muted col-span-2 h-1 rounded-full">
                    <div
                      className="bg-primary h-1 rounded-full"
                      style={{ width: `${c.max ? (100 * c.points) / c.max : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            {b.penalties.excluded_keywords.length > 0 && (
              <p className="text-destructive">
                Judul mengandung kata yang kamu kecualikan (
                {b.penalties.excluded_keywords.join(", ")}), dikurangi {b.penalties.excluded_points}
                .
              </p>
            )}
            {b.penalties.expired && (
              <p className="text-destructive">Deadline sudah lewat, jadi skornya 0.</p>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Belum ada rincian skor.</p>
        )}
      </Section>

      <Section
        title={
          job.sourceLinks.length > 1 ? `Ditemukan di ${job.sourceLinks.length} sumber` : "Sumber"
        }
      >
        <ul className="space-y-2 text-sm">
          {job.sourceLinks.map((s, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              <span>{sourceLabel(s.source)}</span>
              {s.url && (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
                >
                  Buka <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </article>
  );
}
