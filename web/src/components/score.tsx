import { scoreTone } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Score({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn("text-lg font-semibold tabular-nums", scoreTone(value), className)}
      title={`Skor kecocokan ${Math.round(value)} dari 100`}
    >
      {Math.round(value)}
    </span>
  );
}
