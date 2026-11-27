import type { Metadata } from "next";
import { Suspense } from "react";

import { Kanban } from "@/components/kanban";
import { BlockSkeleton } from "@/components/skeletons";
import { getApplications } from "@/lib/queries";

export const metadata: Metadata = { title: "Tracker" };

async function Board() {
  const apps = await getApplications();
  return (
    <>
      <p className="text-muted-foreground text-sm">
        {apps.length} lamaran. Pindahkan kartu dengan tombol panah atau pilihan tahap.
      </p>
      <Kanban apps={apps} />
    </>
  );
}

export default function TrackerPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Tracker</h1>
      <Suspense fallback={<BlockSkeleton className="h-80" />}>
        <Board />
      </Suspense>
    </div>
  );
}
