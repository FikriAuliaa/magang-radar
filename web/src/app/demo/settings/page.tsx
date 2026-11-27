import { SettingsForm } from "@/components/settings-form";
import { DEMO_PROFILE } from "@/lib/demo-data";

export default function DemoSettingsPage() {
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Pengaturan</h1>
      <p className="text-muted-foreground text-sm">
        Profil dan bobot ini menentukan skor tiap lowongan. Di mode demo, isian hanya bisa dilihat.
      </p>
      <SettingsForm profile={DEMO_PROFILE} readOnly />
    </div>
  );
}
