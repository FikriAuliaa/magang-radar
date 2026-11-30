import type { Metadata } from "next";
import { Suspense } from "react";

import { CvCheck } from "@/components/cv-check";
import { PushSettings } from "@/components/push-settings";
import { Section, SettingsForm } from "@/components/settings-form";
import { BlockSkeleton } from "@/components/skeletons";
import { InstagramAccounts, TokenStatus } from "@/components/instagram-settings";
import { canDispatch } from "@/lib/github";
import { getInstagramAccounts, getInstagramTokenStatus, getProfile } from "@/lib/queries";

export const metadata: Metadata = { title: "Pengaturan" };

async function InstagramSection() {
  const [accounts, token] = await Promise.all([getInstagramAccounts(), getInstagramTokenStatus()]);
  return (
    <Section
      title="Instagram"
      aside="Tempel username atau link profil akun info lowongan. Postingannya dibaca tiap pagi."
    >
      <TokenStatus status={token} />
      <InstagramAccounts accounts={accounts} canRunNow={canDispatch()} />
    </Section>
  );
}

async function ProfileSection() {
  return <SettingsForm profile={await getProfile()} />;
}

export default function SettingsPage() {
  return (
    <div className="max-w-4xl">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl">Pengaturan</h1>
      <Section title="Dari CV" aside="Biar AI membaca CV-mu dan mengisi profil.">
        <CvCheck />
      </Section>
      <Suspense fallback={<BlockSkeleton className="h-96" />}>
        <ProfileSection />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-48" />}>
        <InstagramSection />
      </Suspense>
      <Section title="Notifikasi" aside="Kabar tiap pagi kalau ada yang cocok.">
        <PushSettings />
      </Section>
    </div>
  );
}
