import { formatDateTime } from "@/lib/format";
import type { RunSummary } from "@/lib/types";

/** Headline + one quiet line about freshness. Written as a person would say it. */
export function TodayIntro({
  matches,
  total,
  run,
  filtered = false,
}: {
  matches: number;
  total: number;
  run: RunSummary | null;
  filtered?: boolean;
}) {
  const headline = filtered
    ? `${total} lowongan sesuai pencarianmu.`
    : matches > 0
      ? `${matches} lowongan cocok untukmu.`
      : total > 0
        ? "Belum ada yang benar-benar cocok."
        : "Belum ada lowongan baru.";
  const time = run ? formatDateTime(run.startedAt).split(", ").pop() : null;
  const fresh = !run
    ? "Pipeline belum pernah jalan."
    : run.status === "failed"
      ? `Pengecekan terakhir (${formatDateTime(run.startedAt)}) gagal.`
      : run.jobsNew > 0
        ? `Dicek pukul ${time}, ${run.jobsNew} lowongan baru masuk.`
        : `Dicek pukul ${time}, belum ada yang baru.`;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{headline}</h1>
      <p className="text-muted-foreground text-sm">{fresh}</p>
    </>
  );
}
