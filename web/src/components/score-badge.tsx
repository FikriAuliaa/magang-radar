import { cn } from "@/lib/utils";

export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  const tone =
    score >= 70
      ? "bg-emerald-600 text-white"
      : score >= 50
        ? "bg-amber-500 text-white"
        : "bg-muted text-muted-foreground";
  return (
    <div
      className={cn(
        "flex size-11 shrink-0 flex-col items-center justify-center rounded-lg",
        tone,
        className,
      )}
      title="Skor kecocokan"
    >
      <span className="text-base leading-none font-semibold">{Math.round(score)}</span>
      <span className="text-[9px] uppercase opacity-80">skor</span>
    </div>
  );
}
