"use client";

import { ArrowUpRight } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { dismissJob, restoreJob, saveJob } from "@/app/actions/jobs";
import { Button } from "@/components/ui/button";

/** Actions on the detail page. */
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
        toast(msg);
      } catch {
        toast.error("Gagal, coba lagi.");
      }
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {triage === "new" ? (
        <>
          <Button disabled={pending} onClick={() => run(saveJob, "Disimpan ke Tracker")}>
            Simpan ke Tracker
          </Button>
          <Button variant="ghost" disabled={pending} onClick={() => run(dismissJob, "Dilewati")}>
            Lewati
          </Button>
        </>
      ) : (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => run(restoreJob, "Dikembalikan ke Hari ini")}
        >
          {triage === "saved" ? "Keluarkan dari Tracker" : "Tampilkan lagi di Hari ini"}
        </Button>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 px-2 text-sm underline underline-offset-4"
        >
          Buka lowongan <ArrowUpRight className="size-3.5" />
        </a>
      )}
    </div>
  );
}
