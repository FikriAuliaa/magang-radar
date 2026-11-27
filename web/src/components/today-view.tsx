import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { JobListItem } from "@/lib/types";
import { JobRow } from "./job-row";

/** The "Hari ini" list, shared by / and /demo. */
export function TodayView({
  intro,
  filters,
  jobs,
  total,
  moreHref,
  hrefFor,
  actionsFor,
}: {
  intro: ReactNode;
  filters: ReactNode;
  jobs: JobListItem[];
  total?: number;
  moreHref?: string | null;
  hrefFor: (job: JobListItem) => string;
  actionsFor?: (job: JobListItem) => ReactNode;
}) {
  const count = total ?? jobs.length;
  return (
    <div className="space-y-5">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Hari ini</h1>
        {intro}
      </header>
      {filters}
      {jobs.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-6 py-10 text-center text-sm">
          Tidak ada lowongan yang cocok dengan filter ini.
        </p>
      ) : (
        <section aria-label={`${count} lowongan`}>
          <ul className="bg-card divide-y rounded-lg border">
            {jobs.map((job) => (
              <JobRow key={job.id} job={job} href={hrefFor(job)} actions={actionsFor?.(job)} />
            ))}
          </ul>
          {moreHref && (
            <div className="mt-4 flex justify-center">
              <Link
                href={moreHref}
                scroll={false}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Tampilkan lagi · {jobs.length} dari {count}
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
