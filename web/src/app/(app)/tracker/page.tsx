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
        {apps.length === 0
          ? "Kosong. Lowongan yang kamu simpan dari Hari ini muncul di sini."
          : `${apps.length} lamaran.`}
      </p>
      <Kanban apps={apps} />
    </>
  );
}

export default function TrackerPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tracker</h1>
      <Suspense fallback={<BlockSkeleton className="h-80" />}>
        <Board />
      </Suspense>
    </div>
  );
}
