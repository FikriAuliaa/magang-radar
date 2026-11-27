import type { Metadata } from "next";
import { Suspense } from "react";

import { CvCheck } from "@/components/cv-check";
import { PushSettings } from "@/components/push-settings";
import { SettingsCard, SettingsForm } from "@/components/settings-form";
import { BlockSkeleton } from "@/components/skeletons";
import { getProfile } from "@/lib/queries";

export const metadata: Metadata = { title: "Pengaturan" };

async function ProfileSection() {
  const profile = await getProfile();
  return <SettingsForm profile={profile} />;
}

export default function SettingsPage() {
  return (
    <div className="max-w-3xl space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Pengaturan</h1>
        <p className="text-muted-foreground text-sm">
          Atur apa yang kamu cari supaya lowongan teratas benar-benar relevan.
        </p>
      </div>
      <CvCheck />
      <Suspense fallback={<BlockSkeleton className="h-[32rem]" />}>
        <ProfileSection />
      </Suspense>
      <SettingsCard
        title="Notifikasi"
        hint="Dikirim tiap pagi setelah pipeline jalan, kalau ada lowongan baru yang cocok."
      >
        <PushSettings />
      </SettingsCard>
    </div>
  );
}
