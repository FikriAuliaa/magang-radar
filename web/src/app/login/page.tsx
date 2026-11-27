import { BriefcaseBusiness } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BriefcaseBusiness className="text-primary size-5" /> MagangRadar
          </CardTitle>
          <CardDescription>Masuk untuk melihat lowongan hari ini.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={<div className="h-28" />}>
            <Form searchParams={searchParams} />
          </Suspense>
          <p className="text-muted-foreground text-center text-xs">
            Recruiter? Lihat{" "}
            <Link href="/demo" className="underline">
              mode demo
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
