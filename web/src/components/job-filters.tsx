import { Button } from "@/components/ui/button";

const selectClass =
  "h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** Plain GET form: works without JavaScript and keeps filters in the URL. */
export function JobFilters({
  action,
  minScore,
  remote,
  paid,
  source,
  sources,
}: {
  action: string;
  minScore: number;
  remote: boolean;
  paid: boolean;
  source: string | null;
  sources: string[];
}) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1.5">
        <span className="text-muted-foreground">Skor ≥</span>
        <select name="min" defaultValue={String(minScore)} className={selectClass}>
          {[0, 30, 50, 60, 70, 80].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <select name="source" defaultValue={source ?? ""} className={selectClass} aria-label="Sumber">
        <option value="">Semua sumber</option>
        {sources.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          name="remote"
          value="1"
          defaultChecked={remote}
          className="accent-primary size-4"
        />
        Remote
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          name="paid"
          value="1"
          defaultChecked={paid}
          className="accent-primary size-4"
        />
        Berbayar
      </label>
      <Button type="submit" size="sm" variant="outline">
        Terapkan
      </Button>
    </form>
  );
}
