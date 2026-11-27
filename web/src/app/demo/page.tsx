import type { Metadata } from "next";
import { Suspense } from "react";

import { JobFilters } from "@/components/job-filters";
import { TodayIntro } from "@/components/run-status";
import { ListSkeleton } from "@/components/skeletons";
import { TodayView } from "@/components/today-view";
import { getDemo } from "@/lib/demo-server";

export const metadata: Metadata = { title: "Demo" };

type SP = Record<string, string | string[] | undefined>;

async function Today({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, demo] = await Promise.all([searchParams, getDemo()]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const minScore = Number(one(sp.min) ?? 0) || 0;
  const remote = one(sp.remote) === "1";
  const paid = one(sp.paid) === "1";
  const source = one(sp.source) || null;
  const country = one(sp.country) || null;
  const q = (one(sp.q) ?? "").trim().toLowerCase();

  const fresh = demo.jobs.filter((j) => j.triage === "new");
  const jobs = fresh
    .filter(
      (j) =>
        j.score >= minScore &&
        (!remote || j.isRemote) &&
        (!paid || j.isPaid) &&
        (!source || j.sources.includes(source)) &&
        (!country || j.country === country) &&
        (!q || [j.title, j.company ?? "", ...j.skills].join(" ").toLowerCase().includes(q)),
    )
    .sort((a, b) => b.score - a.score);
  const countries = Object.entries(
    fresh.reduce<Record<string, number>>((acc, j) => {
      if (j.country) acc[j.country] = (acc[j.country] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([c, n]) => ({ country: c, n }))
    .sort((a, b) => b.n - a.n);

  return (
    <TodayView
      intro={
        <TodayIntro
          total={jobs.length}
          run={demo.lastRun}
          filtered={Boolean(q || country || source || remote || paid || minScore)}
        />
      }
      filters={
        <JobFilters
          action="/demo"
          q={q}
          minScore={minScore}
          remote={remote}
          paid={paid}
          source={source}
          country={country}
          sources={["gmail-job-alerts", "greenhouse", "lever", "manual"]}
          countries={countries}
        />
      }
      jobs={jobs}
      hrefFor={(j) => `/demo/jobs/${j.id}`}
    />
  );
}

export default function DemoTodayPage({ searchParams }: PageProps<"/demo">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}
