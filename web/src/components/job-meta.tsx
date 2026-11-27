import { countryLabel, deadlineHint, WORK_TYPE_LABELS } from "@/lib/format";
import type { JobListItem } from "@/lib/types";
import { cn } from "@/lib/utils";

type Meta = Pick<JobListItem, "workType" | "isPaid" | "isRemote" | "deadline">;

/** "Magang · Berbayar · Remote · deadline 3 hari lagi" as plain text, urgent parts highlighted. */
export function JobMeta({ job, className }: { job: Meta; className?: string }) {
  const deadline = deadlineHint(job.deadline);
  const parts = [
    job.workType === "internship" ? WORK_TYPE_LABELS.internship : null,
    job.isPaid ? "Berbayar" : null,
    job.isRemote ? "Remote" : null,
  ].filter(Boolean) as string[];
  if (!parts.length && !deadline) return null;
  return (
    <p className={cn("text-muted-foreground text-xs", className)}>
      {parts.join(" · ")}
      {deadline && (
        <>
          {parts.length > 0 && " · "}
          <span className="text-destructive font-medium">{deadline}</span>
        </>
      )}
    </p>
  );
}

/** Skills as comma-separated text; those matching the profile are emphasized. */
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
    <p className="text-muted-foreground text-xs leading-relaxed">
      {shown.map((s, i) => (
        <span key={s}>
          {i > 0 && ", "}
          <span
            className={m.has(s.toLowerCase()) ? "text-accent-foreground font-medium" : undefined}
          >
            {s}
          </span>
        </span>
      ))}
      {sorted.length > max && <span> +{sorted.length - max}</span>}
    </p>
  );
}

export function placeLine(job: Pick<JobListItem, "company" | "location" | "country">): string {
  const where = job.location ?? (job.country ? countryLabel(job.country) : null);
  return [job.company ?? "Perusahaan tidak disebut", where].filter(Boolean).join(" · ");
}
