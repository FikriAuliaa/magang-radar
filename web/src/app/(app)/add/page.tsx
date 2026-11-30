import type { Metadata } from "next";
import { Suspense } from "react";

import { AddForm } from "@/components/add-form";

export const metadata: Metadata = { title: "Tambah lowongan" };

type SP = Record<string, string | string[] | undefined>;

async function Form({ searchParams }: { searchParams: Promise<SP> }) {
  const { url } = await searchParams;
  const initial = typeof url === "string" && /^https?:\/\//i.test(url) ? url.slice(0, 500) : "";
  return <AddForm initialUrl={initial} />;
}

export default function AddPage({ searchParams }: PageProps<"/add">) {
  return (
    <div className="max-w-2xl">
      <Suspense fallback={<AddForm />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
