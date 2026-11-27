import { Suspense } from "react";

import { JobActions } from "@/components/job-actions";
import { JobFilters } from "@/components/job-filters";
import { TodayIntro } from "@/components/run-status";
import { ListSkeleton } from "@/components/skeletons";
import { TodayView } from "@/components/today-view";
import { getCountries, getLastRun, getSourceNames, getTodayJobs } from "@/lib/queries";

type SP = Record<string, string | string[] | undefined>;
const PAGE = 60;

function moreLink(sp: SP, limit: number): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp))
    if (typeof v === "string" && v && k !== "limit") params.set(k, v);
  params.set("limit", String(limit));
  return `/?${params}`;
}

async function Today({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const minScore = Math.max(0, Math.min(100, Number(one(sp.min) ?? 0) || 0));
  const remote = one(sp.remote) === "1";
  const paid = one(sp.paid) === "1";
  const source = one(sp.source) || null;
  const country = one(sp.country) || null;
  const q = (one(sp.q) ?? "").trim().slice(0, 80);
  const limit = Math.max(PAGE, Math.min(500, Number(one(sp.limit)) || PAGE));

  const [{ jobs, total }, run, sources, countries] = await Promise.all([
    getTodayJobs({ minScore, remote, paid, source, country, q, limit }),
    getLastRun(),
    getSourceNames(),
    getCountries(),
  ]);

  return (
    <TodayView
      intro={
        <TodayIntro
          total={total}
          run={run}
          filtered={Boolean(q || country || source || remote || paid || minScore)}
        />
      }
      filters={
        <JobFilters
          action="/"
          q={q}
          minScore={minScore}
          remote={remote}
          paid={paid}
          source={source}
          country={country}
          sources={sources}
          countries={countries}
        />
      }
      jobs={jobs}
      emptyHint={
        q
          ? `Tidak ada hasil untuk "${q}". Coba kata lain atau hapus filter.`
          : "Coba longgarkan filter, atau atur bidang yang kamu cari di Pengaturan."
      }
      total={total}
      moreHref={total > jobs.length ? moreLink(sp, limit + PAGE) : null}
      hrefFor={(j) => `/jobs/${j.id}`}
      actionsFor={(j) => <JobActions jobId={j.id} url={j.url} triage={j.triage} />}
    />
  );
}

export default function TodayPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hari ini</h1>
          <ListSkeleton />
        </div>
      }
    >
      <Today searchParams={searchParams} />
    </Suspense>
  );
}
