import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsForm } from "@/components/settings-form";
import { BlockSkeleton } from "@/components/skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfile } from "@/lib/queries";

export const metadata: Metadata = { title: "Pengaturan" };

async function ProfileSection() {
  const profile = await getProfile();
  return <SettingsForm profile={profile} />;
}

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Pengaturan</h1>
      <Suspense fallback={<BlockSkeleton className="h-[32rem]" />}>
        <ProfileSection />
      </Suspense>
      <Card>
        <CardHeader>
          <CardTitle>Notifikasi</CardTitle>
          <CardDescription>Push notification hadir di fase berikutnya.</CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Di iPhone, notifikasi hanya berfungsi setelah web ditambahkan lewat “Add to Home Screen”.
        </CardContent>
      </Card>
    </div>
  );
}
