import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JobDetailView } from "@/components/job-detail-view";
import { BlockSkeleton } from "@/components/skeletons";
import { getDemo } from "@/lib/demo-server";

async function Job({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, demo] = await Promise.all([params, getDemo()]);
  const job = demo.jobs.find((j) => j.id === id);
  if (!job) notFound();
  return <JobDetailView job={job} backHref="/demo" trackerHref="/demo/tracker" />;
}

export default function DemoJobPage({ params }: PageProps<"/demo/jobs/[id]">) {
  return (
    <Suspense fallback={<BlockSkeleton className="h-96" />}>
      <Job params={params} />
    </Suspense>
  );
}
