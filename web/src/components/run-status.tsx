import { formatDateTime } from "@/lib/format";
import type { RunSummary } from "@/lib/types";

/** One natural sentence about the job count and the last pipeline run. */
export function TodayIntro({
  total,
  run,
  filtered = false,
}: {
  total: number;
  run: RunSummary | null;
  filtered?: boolean;
}) {
  const runText = !run
    ? "Pipeline belum pernah jalan."
    : run.status === "running"
      ? "Pipeline sedang berjalan."
      : run.status === "failed"
        ? `Pipeline terakhir gagal (${formatDateTime(run.startedAt)}).`
        : `Terakhir diperbarui ${formatDateTime(run.startedAt)}, ${run.jobsNew} lowongan baru masuk${run.status === "partial" ? " (sebagian sumber gagal)" : ""}.`;
  return (
    <p className="text-muted-foreground text-sm">
      {total} lowongan {filtered ? "sesuai filter" : "belum kamu tinjau"}. {runText}
    </p>
  );
}
