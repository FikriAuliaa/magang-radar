import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JobActions } from "@/components/job-actions";
import { JobDetailView } from "@/components/job-detail-view";
import { BlockSkeleton } from "@/components/skeletons";
import { getJob } from "@/lib/queries";

async function Job({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) notFound();
  return (
    <JobDetailView
      job={job}
      backHref="/"
      actions={<JobActions jobId={job.id} url={job.url} triage={job.triage} compact={false} />}
    />
  );
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense fallback={<BlockSkeleton className="h-96" />}>
      <Job params={params} />
    </Suspense>
  );
}
