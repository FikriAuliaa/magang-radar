"use client";

import { Bookmark, ExternalLink, RotateCcw, X } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { dismissJob, restoreJob, saveJob } from "@/app/actions/jobs";
import { Button } from "@/components/ui/button";

export function JobActions({
  jobId,
  url,
  triage,
  compact = true,
}: {
  jobId: string;
  url: string | null;
  triage: "new" | "saved" | "dismissed";
  compact?: boolean;
}) {
  const [pending, start] = useTransition();
  const run = (fn: (id: string) => Promise<void>, msg: string) =>
    start(async () => {
      try {
        await fn(jobId);
        toast.success(msg);
      } catch {
        toast.error("Gagal, coba lagi.");
      }
    });

  return (
    <div className="flex items-center gap-1">
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-8 items-center justify-center rounded-md"
          aria-label="Buka link lowongan"
        >
          <ExternalLink className="size-4" />
        </a>
      )}
      {triage === "new" ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(dismissJob, "Diabaikan")}
          >
            <X className="size-4" />
            {!compact && "Abaikan"}
            {compact && <span className="sr-only">Abaikan</span>}
          </Button>
          <Button size="sm" disabled={pending} onClick={() => run(saveJob, "Disimpan ke Tracker")}>
            <Bookmark className="size-4" />
            Simpan
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(restoreJob, "Dikembalikan ke Hari ini")}
        >
          <RotateCcw className="size-4" />
          {triage === "saved" ? "Kembalikan" : "Batalkan abaikan"}
        </Button>
      )}
    </div>
  );
}
