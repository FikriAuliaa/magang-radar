import { ArrowLeft, ArrowUpRight, MapPin } from "lucide-react";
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
import { CompanyAvatar } from "./company-avatar";
import { JobMeta, SkillList } from "./job-meta";
import { Score } from "./score";

const COMPONENT_LABELS: Record<string, string> = {
  skills: "Skill yang cocok",
  title_keywords: "Sesuai bidang yang kamu cari",
  internship: "Lowongan magang",
  location: "Lokasi cocok atau remote",
  paid: "Berbayar",
  freshness: "Masih baru (3 hari)",
  deadline: "Deadline belum lewat",
};

const yesNo = (v: boolean | null) => (v === null ? "Tidak disebut" : v ? "Ya" : "Tidak");

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-card space-y-3 rounded-xl border p-5">
      <h2 className="font-semibold">{title}</h2>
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
    <article className="max-w-3xl space-y-4">
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Kembali
      </Link>

      <header className="bg-card space-y-4 rounded-xl border p-5">
        <div className="flex gap-4">
          <CompanyAvatar name={job.company} className="size-12 text-base" />
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-xl leading-tight font-bold tracking-tight sm:text-2xl">
              {job.title}
            </h1>
            <p className="text-muted-foreground">{job.company ?? "Perusahaan tidak disebut"}</p>
            {job.location && (
              <p className="text-muted-foreground flex items-center gap-1 text-sm">
                <MapPin className="size-3.5" /> {job.location}
              </p>
            )}
          </div>
          <Score value={job.score} className="h-fit px-3 py-1.5 text-lg" />
        </div>
        <JobMeta job={job} />
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          {actions}
          {job.application && (
            <Link href={trackerHref} className="text-primary text-sm font-medium hover:underline">
              Di Tracker: {STAGE_LABELS[job.application.stage]}
            </Link>
          )}
        </div>
      </header>

      {job.summary && (
        <Card title="Ringkasan">
          <p className="leading-relaxed">{job.summary}</p>
          <SkillList skills={job.skills} matched={job.matchedSkills} max={20} />
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Detail">
          <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-2 text-sm">
            {fields.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!job.summary && <SkillList skills={job.skills} matched={job.matchedSkills} max={20} />}
        </Card>

        <Card title="Kenapa skornya segini">
          {b ? (
            <div className="space-y-2.5 text-sm">
              {(Object.keys(COMPONENT_LABELS) as (keyof typeof b.components)[])
                .map((key) => [key, b.components[key]] as const)
                .filter(([, c]) => c)
                .map(([key, c]) => (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between gap-3">
                      <span>
                        {COMPONENT_LABELS[key]}
                        {c.matched && c.matched.length > 0 && (
                          <span className="text-muted-foreground"> · {c.matched.join(", ")}</span>
                        )}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {c.points}/{c.max}
                      </span>
                    </div>
                    <div className="bg-muted h-1.5 rounded-full">
                      <div
                        className="bg-primary h-1.5 rounded-full"
                        style={{ width: `${c.max ? (100 * c.points) / c.max : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              {b.penalties.excluded_keywords.length > 0 && (
                <p className="text-destructive">
                  Judul mengandung kata yang kamu kecualikan (
                  {b.penalties.excluded_keywords.join(", ")}), dikurangi{" "}
                  {b.penalties.excluded_points}.
                </p>
              )}
              {b.penalties.expired && (
                <p className="text-destructive">Deadline sudah lewat, jadi skornya 0.</p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">Belum ada rincian skor.</p>
          )}
        </Card>
      </div>

      <Card
        title={
          job.sourceLinks.length > 1 ? `Ditemukan di ${job.sourceLinks.length} sumber` : "Sumber"
        }
      >
        <ul className="divide-y text-sm">
          {job.sourceLinks.map((s, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
            >
              <span>{sourceLabel(s.source)}</span>
              {s.url && (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary inline-flex items-center gap-0.5 font-medium"
                >
                  Buka <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </article>
  );
}
