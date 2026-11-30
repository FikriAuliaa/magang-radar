import { Suspense } from "react";

import { JobFilters } from "@/components/job-filters";
import { TodayIntro } from "@/components/run-status";
import { ListSkeleton } from "@/components/skeletons";
import { TodayView } from "@/components/today-view";
import { buildInbox } from "@/lib/inbox";
import {
  getCountries,
  getInstagramTokenStatus,
  getLastRun,
  getProfile,
  getSourceNames,
  getStageCounts,
  getTodayJobs,
} from "@/lib/queries";
import { TodayAside } from "@/components/today-aside";
import { TokenBanner } from "@/components/token-banner";

type SP = Record<string, string | string[] | undefined>;

async function Today({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const minScore = Math.max(0, Math.min(100, Number(one(sp.min) ?? 0) || 0));
  const remote = one(sp.remote) === "1";
  const paid = one(sp.paid) === "1";
  const source = one(sp.source) || null;
  const country = one(sp.country) || null;
  const q = (one(sp.q) ?? "").trim().slice(0, 80);
  const filtered = Boolean(q || country || source || remote || paid || minScore);

  const [{ jobs, total }, run, sources, countries, stages, profile, igToken] = await Promise.all([
    getTodayJobs({ minScore, remote, paid, source, country, q, limit: 400 }),
    getLastRun(),
    getSourceNames(),
    getCountries(),
    getStageCounts(),
    getProfile(),
    getInstagramTokenStatus(),
  ]);
  const inbox = buildInbox(jobs);

  return (
    <TodayView
      intro={
        <TodayIntro matches={inbox.featured.length} total={total} run={run} filtered={filtered} />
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
      inbox={inbox}
      empty={
        q
          ? `Tidak ada yang cocok dengan "${q}".`
          : filtered
            ? "Tidak ada lowongan dengan filter ini."
            : "Semua lowongan sudah kamu tinjau. Yang baru akan muncul besok pagi."
      }
      hrefBase="/jobs/"
      interactive
      banner={<TokenBanner status={igToken} />}
      aside={<TodayAside stages={stages} fields={profile.fields} base="" interactive />}
    />
  );
}

export default function TodayPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}
