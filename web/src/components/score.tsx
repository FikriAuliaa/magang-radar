import { cn } from "@/lib/utils";

/** Score as a plain monospaced number; only good matches get the signal colour. */
export function Score({ value, className }: { value: number; className?: string }) {
  const v = Math.round(value);
  return (
    <span
      title={`Skor kecocokan ${v} dari 100`}
      className={cn(
        "font-mono tabular-nums",
        v >= 60
          ? "text-signal-ink font-semibold"
          : v >= 40
            ? "text-foreground"
            : "text-muted-foreground",
        className,
      )}
    >
      {v}
    </span>
  );
}
