import { deadlineHint } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { cn } from "@/lib/utils";

type Meta = Pick<JobListItem, "workType" | "isPaid" | "isRemote" | "deadline">;

/** "magang · berbayar · remote · deadline besok", lowercase plain text; only the deadline is coloured. */
export function JobMeta({ job, className }: { job: Meta; className?: string }) {
  const parts = [
    job.workType === "internship" ? "magang" : job.workType === "fulltime" ? "full-time" : null,
    job.isPaid ? "berbayar" : null,
    job.isRemote ? "remote" : null,
  ].filter(Boolean) as string[];
  const deadline = deadlineHint(job.deadline);
  if (!parts.length && !deadline) return null;
  return (
    <span className={cn("text-muted-foreground", className)}>
      {parts.join(" · ")}
      {deadline && (
        <>
          {parts.length > 0 && " · "}
          <span className="text-signal-ink font-medium">{deadline}</span>
        </>
      )}
    </span>
  );
}

/** One line of reasons instead of a cloud of chips: "cocok: SQL, Python, Docker". */
export function MatchLine({ matched, className }: { matched: string[]; className?: string }) {
  if (!matched.length) return null;
  return (
    <span className={cn("text-muted-foreground", className)}>
      cocok: <span className="text-foreground">{matched.join(", ")}</span>
    </span>
  );
}

/** Full skill list as plain comma text, profile matches in the foreground colour. */
export function SkillList({ skills, matched }: { skills: string[]; matched: string[] }) {
  if (!skills.length) return null;
  const m = new Set(matched.map((s) => s.toLowerCase()));
  return (
    <p className="text-muted-foreground text-sm leading-relaxed">
      {skills.map((s, i) => (
        <span key={s}>
          {i > 0 && ", "}
          <span className={m.has(s.toLowerCase()) ? "text-foreground font-medium" : undefined}>
            {s}
          </span>
        </span>
      ))}
    </p>
  );
}
