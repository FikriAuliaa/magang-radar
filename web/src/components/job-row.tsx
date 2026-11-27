import Link from "next/link";
import type { ReactNode } from "react";

import { relativeDays, sourceLabel } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { JobMeta, placeLine, SkillList } from "./job-meta";
import { Score } from "./score";

export function JobRow({
  job,
  href,
  actions,
}: {
  job: JobListItem;
  href: string;
  actions?: ReactNode;
}) {
  return (
    <li className="flex gap-4 px-4 py-4 sm:px-5">
      <Score value={job.score} className="w-8 shrink-0 pt-0.5 text-right" />
      <div className="min-w-0 flex-1 space-y-1">
        <Link href={href} className="block leading-snug font-medium hover:underline">
          {job.title}
        </Link>
        <p className="text-muted-foreground truncate text-sm">{placeLine(job)}</p>
        <JobMeta job={job} />
        <SkillList skills={job.skills} matched={job.matchedSkills} />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1">
          <span className="text-muted-foreground text-xs">
            {relativeDays(job.firstSeenAt)} lewat {job.sources.map(sourceLabel).join(", ") || "-"}
          </span>
          {actions}
        </div>
      </div>
    </li>
  );
}
