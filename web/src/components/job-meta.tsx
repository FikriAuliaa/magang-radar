import { CalendarClock } from "lucide-react";
import type { ReactNode } from "react";

import { countryLabel, deadlineHint, WORK_TYPE_LABELS } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const CHIP = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium";

export function Chip({
  tone,
  children,
}: {
  tone: "violet" | "green" | "sky" | "red" | "gray";
  children: ReactNode;
}) {
  const tones = {
    violet: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
    green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
    red: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
    gray: "bg-muted text-muted-foreground",
  };
  return <span className={cn(CHIP, tones[tone])}>{children}</span>;
}

type Meta = Pick<JobListItem, "workType" | "isPaid" | "isRemote" | "deadline">;

/** Coloured chips: Magang (violet), Berbayar (green), Remote (sky), close deadline (red). */
export function JobMeta({ job, className }: { job: Meta; className?: string }) {
  const deadline = deadlineHint(job.deadline);
  if (job.workType !== "internship" && !job.isPaid && !job.isRemote && !deadline) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {job.workType === "internship" && <Chip tone="violet">{WORK_TYPE_LABELS.internship}</Chip>}
      {job.isPaid && <Chip tone="green">Berbayar</Chip>}
      {job.isRemote && <Chip tone="sky">Remote</Chip>}
      {deadline && (
        <Chip tone="red">
          <CalendarClock className="size-3" />
          {deadline}
        </Chip>
      )}
    </div>
  );
}

/** Skill chips; skills on the profile come first and are highlighted. */
export function SkillList({
  skills,
  matched,
  max = 6,
}: {
  skills: string[];
  matched: string[];
  max?: number;
}) {
  if (!skills.length) return null;
  const m = new Set(matched.map((s) => s.toLowerCase()));
  const sorted = [...skills].sort(
    (a, b) => Number(m.has(b.toLowerCase())) - Number(m.has(a.toLowerCase())),
  );
  const shown = sorted.slice(0, max);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((s) => (
        <span
          key={s}
          className={cn(
            "rounded-md border px-1.5 py-0.5 text-xs",
            m.has(s.toLowerCase())
              ? "border-primary/30 bg-accent text-accent-foreground font-medium"
              : "text-muted-foreground bg-muted border-transparent",
          )}
        >
          {s}
        </span>
      ))}
      {sorted.length > max && (
        <span className="text-muted-foreground px-1 py-0.5 text-xs">+{sorted.length - max}</span>
      )}
    </div>
  );
}

export function placeLine(job: Pick<JobListItem, "location" | "country">): string | null {
  return job.location ?? (job.country ? countryLabel(job.country) : null);
}
