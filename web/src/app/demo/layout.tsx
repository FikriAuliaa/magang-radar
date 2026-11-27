import Link from "next/link";

import { AppShell } from "@/components/app-shell";

export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  return (
    <AppShell
      base="/demo"
      banner={
        <div className="bg-accent text-accent-foreground px-4 py-2 text-center text-sm">
          Mode demo: semua perusahaan dan lowongan di sini fiktif.{" "}
          <Link
            href="https://github.com/FikriAuliaa/magang-radar"
            className="font-medium underline underline-offset-4"
          >
            Lihat kode di GitHub
          </Link>
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
