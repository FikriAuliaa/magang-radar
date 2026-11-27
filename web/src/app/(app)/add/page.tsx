import type { Metadata } from "next";

import { AddForm } from "@/components/add-form";

export const metadata: Metadata = { title: "Tambah manual" };

export default function AddPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <AddForm />
    </div>
  );
}
