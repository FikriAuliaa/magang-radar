import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { JobListItem } from "@/lib/types";
import { JobCard } from "./job-card";

/** The "Hari ini" list, shared by / and /demo. */
export function TodayView({
  intro,
  filters,
  jobs,
  total,
  moreHref,
  emptyHint,
  hrefFor,
  actionsFor,
}: {
  intro: ReactNode;
  filters: ReactNode;
  jobs: JobListItem[];
  total?: number;
  moreHref?: string | null;
  emptyHint?: ReactNode;
  hrefFor: (job: JobListItem) => string;
  actionsFor?: (job: JobListItem) => ReactNode;
}) {
  const count = total ?? jobs.length;
  return (
    <div className="space-y-5">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hari ini</h1>
        {intro}
      </header>
      {filters}
      {jobs.length === 0 ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed px-6 py-12 text-center text-sm">
          <p>Belum ada lowongan yang cocok.</p>
          {emptyHint && <p className="mt-1">{emptyHint}</p>}
        </div>
      ) : (
        <section aria-label={`${count} lowongan`}>
          <ul className="grid grid-cols-1 gap-3">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} href={hrefFor(job)} actions={actionsFor?.(job)} />
            ))}
          </ul>
          {moreHref && (
            <div className="mt-5 flex justify-center">
              <Link
                href={moreHref}
                scroll={false}
                className={buttonVariants({ variant: "outline" })}
              >
                Tampilkan lebih banyak · {jobs.length} dari {count}
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
