import type { Metadata } from "next";

export const metadata: Metadata = { title: "Insight" };

export default function InsightPage() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">Insight</h1>
      <p className="text-muted-foreground text-sm">
        Grafik skill, tren lowongan, dan funnel lamaran hadir di fase berikutnya.
      </p>
    </div>
  );
}
