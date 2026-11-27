import { Suspense } from "react";

import { Kanban } from "@/components/kanban";
import { BlockSkeleton } from "@/components/skeletons";
import { getDemo } from "@/lib/demo-server";

async function Board() {
  const demo = await getDemo();
  return <Kanban apps={demo.applications} readOnly jobHrefPrefix="/demo/jobs/" />;
}

export default function DemoTrackerPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tracker</h1>
      <p className="text-muted-foreground text-sm">
        Di versi asli, kartu bisa dipindah antar tahap dan setiap perpindahan dicatat untuk
        menghitung tingkat respons.
      </p>
      <Suspense fallback={<BlockSkeleton className="h-80" />}>
        <Board />
      </Suspense>
    </div>
  );
}
