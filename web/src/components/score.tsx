import { cn } from "@/lib/utils";

export function scoreClasses(value: number): string {
  if (value >= 70)
    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300";
  if (value >= 50) return "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300";
  return "bg-muted text-muted-foreground";
}

export function Score({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-10 justify-center rounded-lg px-2 py-1 text-sm font-semibold tabular-nums",
        scoreClasses(value),
        className,
      )}
      title={`Skor kecocokan ${Math.round(value)} dari 100`}
    >
      {Math.round(value)}
    </span>
  );
}
