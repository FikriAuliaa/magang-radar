import { SettingsForm } from "@/components/settings-form";
import { DEMO_PROFILE } from "@/lib/demo-data";

export default function DemoSettingsPage() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pengaturan</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">Di demo, isian hanya bisa dilihat.</p>
      <SettingsForm profile={DEMO_PROFILE} readOnly />
    </div>
  );
}
