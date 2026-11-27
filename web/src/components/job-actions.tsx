"use client";

import { ArrowUpRight, Bookmark } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { dismissJob, restoreJob, saveJob } from "@/app/actions/jobs";
import { Button } from "@/components/ui/button";

export function JobActions({
  jobId,
  url,
  triage,
}: {
  jobId: string;
  url: string | null;
  triage: "new" | "saved" | "dismissed";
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
    <div className="flex items-center gap-1.5">
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground inline-flex h-7 items-center gap-0.5 rounded-md px-2 text-[0.8rem] font-medium"
        >
          Buka <ArrowUpRight className="size-3.5" />
        </a>
      )}
      {triage === "new" ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            disabled={pending}
            onClick={() => run(dismissJob, "Disembunyikan dari Hari ini")}
          >
            Lewati
          </Button>
          <Button size="sm" disabled={pending} onClick={() => run(saveJob, "Masuk ke Tracker")}>
            <Bookmark className="size-3.5" />
            Simpan
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(restoreJob, "Kembali ke Hari ini")}
        >
          {triage === "saved" ? "Keluarkan dari Tracker" : "Tampilkan lagi"}
        </Button>
      )}
    </div>
  );
}
