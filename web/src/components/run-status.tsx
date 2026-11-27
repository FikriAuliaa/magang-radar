import { formatDateTime, RUN_STATUS_LABELS } from "@/lib/format";
import type { RunSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

export function RunStatus({ run }: { run: RunSummary | null }) {
  if (!run) return <p className="text-muted-foreground text-sm">Pipeline belum pernah berjalan.</p>;
  const dot = {
    success: "bg-emerald-500",
    partial: "bg-amber-500",
    failed: "bg-red-500",
    running: "bg-sky-500 animate-pulse",
  }[run.status];
  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
      <span className={cn("inline-block size-2 rounded-full", dot)} />
      <span>
        Run terakhir {formatDateTime(run.startedAt)} WIB · {RUN_STATUS_LABELS[run.status]}
      </span>
      <span>· {run.jobsNew} lowongan baru</span>
    </p>
  );
}
