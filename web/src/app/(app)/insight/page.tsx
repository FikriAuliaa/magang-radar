import type { Metadata } from "next";

export const metadata: Metadata = { title: "Insight" };

export default function InsightPage() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Insight</h1>
      <p className="text-muted-foreground text-sm">
        Segera hadir: skill yang paling dicari, tren lowongan per minggu, dan perjalanan lamaranmu.
      </p>
    </div>
  );
}
