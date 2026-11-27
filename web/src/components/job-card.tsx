import { CalendarClock, MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { daysUntil, relativeDays, WORK_TYPE_LABELS } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ScoreBadge } from "./score-badge";

export function JobBadges({
  job,
}: {
  job: Pick<JobListItem, "isRemote" | "isPaid" | "deadline" | "workType">;
}) {
  const days = daysUntil(job.deadline);
  return (
    <div className="flex flex-wrap gap-1.5">
      {job.workType === "internship" && (
        <Badge variant="secondary">{WORK_TYPE_LABELS.internship}</Badge>
      )}
      {job.isRemote && <Badge variant="outline">Remote</Badge>}
      {job.isPaid && (
        <Badge
          variant="outline"
          className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
        >
          Berbayar
        </Badge>
      )}
      {days !== null && days >= 0 && days <= 7 && (
        <Badge variant="destructive">
          <CalendarClock className="size-3" />
          {days === 0 ? "Deadline hari ini" : `Deadline ${days} hari`}
        </Badge>
      )}
    </div>
  );
}

export function SkillChips({ skills, matched }: { skills: string[]; matched: string[] }) {
  if (!skills.length) return null;
  const m = new Set(matched.map((s) => s.toLowerCase()));
  return (
    <div className="flex flex-wrap gap-1">
      {skills.slice(0, 10).map((s) => (
        <span
          key={s}
          className={cn(
            "rounded-md px-1.5 py-0.5 text-xs",
            m.has(s.toLowerCase())
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {s}
        </span>
      ))}
    </div>
  );
}

/** Presentational job card. `href` is the detail link; `actions` is omitted in demo mode. */
export function JobCard({
  job,
  href,
  actions,
}: {
  job: JobListItem;
  href: string;
  actions?: ReactNode;
}) {
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Link href={href} className="line-clamp-2 leading-snug font-medium hover:underline">
            {job.title}
          </Link>
          <p className="text-muted-foreground mt-0.5 truncate text-sm">
            {job.company ?? "Perusahaan tidak diketahui"}
          </p>
          {job.location && (
            <p className="text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-xs">
              <MapPin className="size-3 shrink-0" />
              {job.location}
            </p>
          )}
        </div>
        <ScoreBadge score={job.score} />
      </div>
      <JobBadges job={job} />
      <SkillChips skills={job.skills} matched={job.matchedSkills} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {relativeDays(job.firstSeenAt)} · {job.sources.join(", ") || "-"}
        </span>
        {actions}
      </div>
    </Card>
  );
}
