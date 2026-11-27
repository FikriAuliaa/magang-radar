import type { Metadata } from "next";

import { AddForm } from "@/components/add-form";

export const metadata: Metadata = { title: "Tambah lowongan" };

export default function AddPage() {
  return (
    <div className="max-w-2xl">
      <AddForm />
    </div>
  );
}
