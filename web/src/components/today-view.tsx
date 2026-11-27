import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { JobListItem } from "@/lib/types";
import { JobCard } from "./job-card";

/** The "Hari ini" list, shared by / and /demo. */
export function TodayView({
  header,
  filters,
  jobs,
  total,
  moreHref,
  hrefFor,
  actionsFor,
}: {
  header: ReactNode;
  filters: ReactNode;
  jobs: JobListItem[];
  total?: number;
  moreHref?: string | null;
  hrefFor: (job: JobListItem) => string;
  actionsFor?: (job: JobListItem) => ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Hari ini</h1>
        {header}
      </div>
      {filters}
      {jobs.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
          Tidak ada lowongan baru yang cocok dengan filter ini.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {total ?? jobs.length} lowongan, diurutkan dari skor tertinggi
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} href={hrefFor(job)} actions={actionsFor?.(job)} />
            ))}
          </div>
          {moreHref && (
            <div className="flex justify-center">
              <Link
                href={moreHref}
                scroll={false}
                className={buttonVariants({ variant: "outline" })}
              >
                Tampilkan lebih banyak ({jobs.length} dari {total})
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
