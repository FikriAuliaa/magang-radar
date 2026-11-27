import type { Metadata } from "next";
import { Suspense } from "react";

import { JobFilters } from "@/components/job-filters";
import { TodayIntro } from "@/components/run-status";
import { ListSkeleton } from "@/components/skeletons";
import { TodayView } from "@/components/today-view";
import { getDemo } from "@/lib/demo-server";
import { buildInbox } from "@/lib/inbox";
import { TodayAside } from "@/components/today-aside";
import { DEMO_PROFILE } from "@/lib/demo-data";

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
  const jobs = fresh.filter(
    (j) =>
      j.score >= minScore &&
      (!remote || j.isRemote) &&
      (!paid || j.isPaid) &&
      (!source || j.sources.includes(source)) &&
      (!country || j.country === country) &&
      (!q || [j.title, j.company ?? "", ...j.skills].join(" ").toLowerCase().includes(q)),
  );
  const countries = Object.entries(
    fresh.reduce<Record<string, number>>((acc, j) => {
      if (j.country) acc[j.country] = (acc[j.country] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([c, n]) => ({ country: c, n }))
    .sort((a, b) => b.n - a.n);
  const inbox = buildInbox(jobs);

  return (
    <TodayView
      intro={
        <TodayIntro
          matches={inbox.featured.length}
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
      inbox={inbox}
      empty="Tidak ada lowongan dengan filter ini."
      hrefBase="/demo/jobs/"
      interactive={false}
      aside={
        <TodayAside
          stages={demo.applications.reduce<Record<string, number>>(
            (acc, a) => ({ ...acc, [a.stage]: (acc[a.stage] ?? 0) + 1 }),
            {},
          )}
          fields={DEMO_PROFILE.fields}
          base="/demo"
          interactive={false}
        />
      }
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
