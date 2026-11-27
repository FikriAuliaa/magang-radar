import type { Metadata } from "next";
import { Suspense } from "react";

import { InsightView } from "@/components/insight-view";
import { BlockSkeleton } from "@/components/skeletons";
import { getInsight } from "@/lib/queries";

export const metadata: Metadata = { title: "Insight" };

async function Content() {
  return <InsightView data={await getInsight()} />;
}

export default function InsightPage() {
  return (
    <Suspense fallback={<BlockSkeleton className="h-[40rem]" />}>
      <Content />
    </Suspense>
  );
}
