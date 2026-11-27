import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsForm } from "@/components/settings-form";
import { BlockSkeleton } from "@/components/skeletons";
import { getProfile } from "@/lib/queries";

export const metadata: Metadata = { title: "Pengaturan" };

async function ProfileSection() {
  const profile = await getProfile();
  return <SettingsForm profile={profile} />;
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Pengaturan</h1>
      <Suspense fallback={<BlockSkeleton className="h-[32rem]" />}>
        <ProfileSection />
      </Suspense>
      <section className="grid gap-4 border-t pt-6 md:grid-cols-[14rem_1fr] md:gap-8">
        <div className="space-y-1">
          <h2 className="font-medium">Notifikasi</h2>
          <p className="text-muted-foreground text-sm">Segera hadir.</p>
        </div>
        <p className="text-muted-foreground text-sm">
          Nanti kamu bisa menerima notifikasi setiap pagi saat ada lowongan yang cocok. Di iPhone,
          notifikasi hanya jalan setelah situs ini ditambahkan lewat “Add to Home Screen”.
        </p>
      </section>
    </div>
  );
}
