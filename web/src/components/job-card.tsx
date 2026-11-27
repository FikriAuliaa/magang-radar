import { MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { relativeDays, sourceLabel } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { CompanyAvatar } from "./company-avatar";
import { JobMeta, placeLine, SkillList } from "./job-meta";
import { Score } from "./score";

export function JobCard({
  job,
  href,
  actions,
}: {
  job: JobListItem;
  href: string;
  actions?: ReactNode;
}) {
  const place = placeLine(job);
  return (
    <li className="bg-card min-w-0 rounded-xl border p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex gap-3">
        <CompanyAvatar name={job.company} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <Link href={href} className="hover:text-primary leading-snug font-semibold">
              {job.title}
            </Link>
            <Score value={job.score} />
          </div>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {job.company ?? "Perusahaan tidak disebut"}
          </p>
          {place && (
            <p className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{place}</span>
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 space-y-2 sm:pl-[52px]">
        <JobMeta job={job} />
        <SkillList skills={job.skills} matched={job.matchedSkills} />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-muted-foreground text-xs">
            {relativeDays(job.firstSeenAt)} · {job.sources.map(sourceLabel).join(", ") || "-"}
          </span>
          {actions}
        </div>
      </div>
    </li>
  );
}
