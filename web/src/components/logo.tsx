import { Radar } from "lucide-react";

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-bold tracking-tight">
      <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg">
        <Radar className="size-4" />
      </span>
      MagangRadar
    </span>
  );
}
