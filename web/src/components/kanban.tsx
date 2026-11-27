"use client";

import { ChevronLeft, ChevronRight, ExternalLink, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { moveApplication, updateNotes } from "@/app/actions/tracker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, STAGE_LABELS } from "@/lib/format";
import { type ApplicationItem, type Stage, STAGES } from "@/lib/types";
import { cn } from "@/lib/utils";

const STAGE_DOT: Record<Stage, string> = {
  saved: "bg-slate-400",
  applied: "bg-blue-500",
  interview: "bg-violet-500",
  offer: "bg-emerald-500",
  rejected: "bg-rose-400",
};
const STAGE_BG: Record<Stage, string> = {
  saved: "bg-slate-100/70 dark:bg-slate-500/10",
  applied: "bg-blue-50 dark:bg-blue-500/10",
  interview: "bg-violet-50 dark:bg-violet-500/10",
  offer: "bg-emerald-50 dark:bg-emerald-500/10",
  rejected: "bg-rose-50 dark:bg-rose-500/10",
};

function AppCard({
  app,
  readOnly,
  jobHref,
}: {
  app: ApplicationItem;
  readOnly: boolean;
  jobHref: string;
}) {
  const [pending, start] = useTransition();
  const [notes, setNotes] = useState(app.notes);
  const [open, setOpen] = useState(false);
  const idx = STAGES.indexOf(app.stage);

  const move = (stage: Stage) =>
    start(async () => {
      try {
        await moveApplication(app.id, stage);
        toast.success(`Dipindah ke ${STAGE_LABELS[stage]}`);
      } catch {
        toast.error("Gagal memindahkan.");
      }
    });
  const save = () =>
    start(async () => {
      try {
        await updateNotes(app.id, notes);
        toast.success("Catatan disimpan");
        setOpen(false);
      } catch {
        toast.error("Gagal menyimpan catatan.");
      }
    });

  return (
    <div
      className={cn("bg-card space-y-1.5 rounded-lg border p-3 shadow-xs", pending && "opacity-60")}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={jobHref}
          className="line-clamp-2 text-sm leading-snug font-medium hover:underline"
        >
          {app.job.title}
        </Link>
        {app.job.url && (
          <a
            href={app.job.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buka link"
            className="text-muted-foreground"
          >
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
      <p className="text-muted-foreground truncate text-xs">
        {app.job.company ?? "-"} · skor {Math.round(app.job.score)}
      </p>
      {app.appliedAt && (
        <p className="text-muted-foreground text-xs">Dilamar {formatDate(app.appliedAt)}</p>
      )}
      {!open && app.notes && (
        <p className="line-clamp-3 text-xs whitespace-pre-wrap">{app.notes}</p>
      )}
      {open && (
        <div className="space-y-2">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Catatan lamaran…"
          />
          <div className="flex justify-end gap-1">
            <Button size="xs" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button size="xs" onClick={save} disabled={pending}>
              Simpan
            </Button>
          </div>
        </div>
      )}
      {!readOnly && !open && (
        <div className="flex items-center gap-1">
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={pending || idx === 0}
            onClick={() => move(STAGES[idx - 1])}
            aria-label="Tahap sebelumnya"
          >
            <ChevronLeft />
          </Button>
          <select
            value={app.stage}
            onChange={(e) => move(e.target.value as Stage)}
            disabled={pending}
            className="border-input bg-background h-6 min-w-0 flex-1 rounded-md border px-1 text-xs"
            aria-label="Pindah tahap"
          >
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABELS[s]}
              </option>
            ))}
          </select>
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={pending || idx === STAGES.length - 1}
            onClick={() => move(STAGES[idx + 1])}
            aria-label="Tahap berikutnya"
          >
            <ChevronRight />
          </Button>
          <Button size="icon-xs" variant="ghost" onClick={() => setOpen(true)} aria-label="Catatan">
            <NotebookPen />
          </Button>
        </div>
      )}
    </div>
  );
}

export function Kanban({
  apps,
  readOnly = false,
  jobHrefPrefix = "/jobs/",
}: {
  apps: ApplicationItem[];
  readOnly?: boolean;
  /** Detail link prefix ("/jobs/" or "/demo/jobs/"); a string because this is a Client Component. */
  jobHrefPrefix?: string;
}) {
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">
      {STAGES.map((stage) => {
        const items = apps.filter((a) => a.stage === stage);
        return (
          <section
            key={stage}
            className={cn("w-64 shrink-0 snap-start rounded-xl p-2 md:w-auto", STAGE_BG[stage])}
          >
            <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium">
              <span className={cn("size-2 rounded-full", STAGE_DOT[stage])} aria-hidden />
              {STAGE_LABELS[stage]}
              <span className="text-muted-foreground ml-auto text-xs font-normal">
                {items.length}
              </span>
            </h2>
            <div className="space-y-2">
              {items.map((a) => (
                <AppCard
                  key={a.id}
                  app={a}
                  readOnly={readOnly}
                  jobHref={`${jobHrefPrefix}${a.job.id}`}
                />
              ))}
              {items.length === 0 && (
                <p className="text-muted-foreground px-1 py-3 text-xs">Belum ada.</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
