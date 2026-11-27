import { Suspense } from "react";

import { InsightView } from "@/components/insight-view";
import { BlockSkeleton } from "@/components/skeletons";
import { getDemo } from "@/lib/demo-server";

async function Content() {
  return <InsightView data={(await getDemo()).insight} />;
}

export default function DemoInsightPage() {
  return (
    <Suspense fallback={<BlockSkeleton className="h-[40rem]" />}>
      <Content />
    </Suspense>
  );
}
