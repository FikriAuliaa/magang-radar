"use client";

import { ArrowUpRight } from "lucide-react";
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
    <div className="-mr-2 flex items-center gap-0.5">
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground inline-flex h-7 items-center gap-0.5 rounded-md px-2 text-[0.8rem]"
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
          <Button
            size="sm"
            variant="ghost"
            className="text-primary hover:text-primary font-medium"
            disabled={pending}
            onClick={() => run(saveJob, "Masuk ke Tracker")}
          >
            Simpan
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(restoreJob, "Kembali ke Hari ini")}
        >
          {triage === "saved" ? "Keluarkan dari Tracker" : "Tampilkan lagi"}
        </Button>
      )}
    </div>
  );
}
