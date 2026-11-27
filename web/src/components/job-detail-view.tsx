import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatDateTime, STAGE_LABELS, WORK_TYPE_LABELS } from "@/lib/format";
import type { JobDetail } from "@/lib/types";
import { JobBadges, SkillChips } from "./job-card";
import { ScoreBadge } from "./score-badge";

const COMPONENT_LABELS: Record<string, string> = {
  skills: "Skill cocok",
  title_keywords: "Kata kunci di judul",
  internship: "Magang",
  location: "Lokasi Surabaya/remote",
  paid: "Berbayar",
  freshness: "Baru (≤ 3 hari)",
  deadline: "Deadline masih berlaku",
};

const yesNo = (v: boolean | null) => (v === null ? "Tidak disebutkan" : v ? "Ya" : "Tidak");

export function JobDetailView({
  job,
  backHref,
  actions,
}: {
  job: JobDetail;
  backHref: string;
  actions?: ReactNode;
}) {
  const b = job.scoreBreakdown;
  const fields: [string, ReactNode][] = [
    ["Perusahaan", job.company ?? "-"],
    ["Lokasi", job.location ?? "-"],
    ["Remote", yesNo(job.isRemote)],
    ["Jenis", WORK_TYPE_LABELS[job.workType]],
    ["Berbayar", yesNo(job.isPaid)],
    ["Durasi", job.durationMonths ? `${job.durationMonths} bulan` : "-"],
    ["Deadline", job.deadline ? formatDate(job.deadline) : "-"],
    ["Diposting", job.postedAt ? formatDateTime(job.postedAt) : "-"],
    ["Pertama terlihat", formatDateTime(job.firstSeenAt)],
    ["Terakhir terlihat", formatDateTime(job.lastSeenAt)],
  ];
  return (
    <div className="space-y-4">
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Kembali
      </Link>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="text-xl leading-snug font-semibold">{job.title}</h1>
          <p className="text-muted-foreground">{job.company}</p>
          <JobBadges job={job} />
        </div>
        <ScoreBadge score={job.score} className="size-14" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {job.application && (
          <Link
            href="/tracker"
            className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          >
            Status lamaran: {STAGE_LABELS[job.application.stage]}
          </Link>
        )}
      </div>

      {job.summary && (
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p>{job.summary}</p>
            <SkillChips skills={job.skills} matched={job.matchedSkills} />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Detail</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {fields.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {!job.summary && job.skills.length > 0 && (
              <div className="mt-3">
                <SkillChips skills={job.skills} matched={job.matchedSkills} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rincian skor</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {b ? (
              <>
                {Object.entries(b.components).map(([key, c]) => (
                  <div key={key}>
                    <div className="flex justify-between">
                      <span>
                        {COMPONENT_LABELS[key] ?? key}
                        {c.matched && c.matched.length > 0 && (
                          <span className="text-muted-foreground"> ({c.matched.join(", ")})</span>
                        )}
                      </span>
                      <span className="tabular-nums">
                        {c.points} / {c.max}
                      </span>
                    </div>
                    <div className="bg-muted mt-1 h-1.5 rounded-full">
                      <div
                        className="bg-primary h-1.5 rounded-full"
                        style={{ width: `${c.max ? (100 * c.points) / c.max : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
                {b.penalties.excluded_keywords.length > 0 && (
                  <p className="text-destructive">
                    Kata kunci dikecualikan ({b.penalties.excluded_keywords.join(", ")}): −
                    {b.penalties.excluded_points}
                  </p>
                )}
                {b.penalties.expired && (
                  <p className="text-destructive">Deadline sudah lewat: skor 0</p>
                )}
                <p className="border-t pt-2 font-medium">Total: {b.total}</p>
              </>
            ) : (
              <p className="text-muted-foreground">Belum ada rincian skor.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sumber ({job.sourceLinks.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1.5 text-sm">
            {job.sourceLinks.map((s, i) => (
              <li key={i} className="flex items-center justify-between gap-2">
                <span>
                  {s.source} <span className="text-muted-foreground">({s.kind})</span>
                </span>
                {s.url && (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    Buka <ExternalLink className="size-3" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
