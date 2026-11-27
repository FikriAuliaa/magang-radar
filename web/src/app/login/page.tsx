import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

type SP = Record<string, string | string[] | undefined>;

async function Form({ searchParams }: { searchParams: Promise<SP> }) {
  const { next } = await searchParams;
  const target =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return <LoginForm next={target} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-xs space-y-6">
        <div className="space-y-1.5">
          <p className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="bg-primary size-2.5 rounded-full" aria-hidden />
            MagangRadar
          </p>
          <p className="text-muted-foreground text-sm">
            Lowongan magang yang cocok, dikumpulkan tiap pagi.
          </p>
        </div>
        <Suspense fallback={<div className="h-28" />}>
          <Form searchParams={searchParams} />
        </Suspense>
        <p className="text-muted-foreground text-xs">
          Mau lihat dulu?{" "}
          <Link href="/demo" className="text-foreground underline underline-offset-4">
            Buka versi demo
          </Link>
        </p>
      </div>
    </main>
  );
}
