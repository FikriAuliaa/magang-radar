"use client";

import { ImagePlus, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";

import { type ExtractState, extractManual, type SaveState, saveManual } from "@/app/actions/add";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WORK_TYPE_LABELS } from "@/lib/format";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 1600;

/** Downscale to <= 1600px JPEG in the browser: keeps uploads well under Vercel's 4.5 MB body cap. */
async function downscale(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.85),
  );
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

const triValue = (v: boolean | null) => (v === null ? "" : String(v));
const selectClass = "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm";

export function AddForm() {
  const [extractState, extractAction, extracting] = useActionState<ExtractState, FormData>(
    extractManual,
    {
      status: "idle",
    },
  );
  const [saveState, saveAction, saving] = useActionState<SaveState, FormData>(saveManual, {
    status: "idle",
  });
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const imageRef = useRef<File | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const f = e.target.files?.[0];
    imageRef.current = null;
    setPreview(null);
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) return setFileError("Hanya JPG atau PNG.");
    if (f.size > MAX_BYTES) return setFileError("Maksimal 5 MB.");
    try {
      imageRef.current = await downscale(f);
    } catch {
      imageRef.current = f;
    }
    setPreview(URL.createObjectURL(imageRef.current));
  }

  function submitExtract(formData: FormData) {
    formData.delete("image_input");
    if (imageRef.current) formData.set("image", imageRef.current);
    return extractAction(formData);
  }

  if (saveState.status === "ok") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {saveState.merged ? "Digabung dengan lowongan yang sudah ada" : "Lowongan ditambahkan"}
          </CardTitle>
          <CardDescription>
            {saveState.merged
              ? "Lowongan yang sama sudah ada, jadi sumber ini ditambahkan ke jejaknya."
              : "Sudah dinilai dan muncul di Hari ini."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Link href={`/jobs/${saveState.jobId}`} className={buttonVariants()}>
            Lihat lowongan
          </Link>
          <a href="/add" className={buttonVariants({ variant: "outline" })}>
            Tambah lagi
          </a>
        </CardContent>
      </Card>
    );
  }

  if (extractState.status === "ok") {
    const x = extractState.extracted;
    return (
      <form action={saveAction} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Periksa hasil ekstraksi</CardTitle>
            <CardDescription>Perbaiki jika ada yang keliru, lalu simpan.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="title">Judul *</Label>
              <Input id="title" name="title" defaultValue={x.title} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company">Perusahaan</Label>
              <Input id="company" name="company" defaultValue={x.company ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="location">Lokasi</Label>
              <Input id="location" name="location" defaultValue={x.location ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="work_type">Jenis</Label>
              <select
                id="work_type"
                name="work_type"
                defaultValue={x.work_type}
                className={selectClass}
              >
                {Object.entries(WORK_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deadline">Deadline</Label>
              <Input id="deadline" name="deadline" type="date" defaultValue={x.deadline ?? ""} />
            </div>
            {(
              [
                ["is_remote", "Remote", x.is_remote],
                ["is_paid", "Berbayar", x.is_paid],
              ] as const
            ).map(([name, label, v]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={name}>{label}</Label>
                <select id={name} name={name} defaultValue={triValue(v)} className={selectClass}>
                  <option value="">Tidak disebutkan</option>
                  <option value="true">Ya</option>
                  <option value="false">Tidak</option>
                </select>
              </div>
            ))}
            <div className="space-y-1.5">
              <Label htmlFor="duration_months">Durasi (bulan)</Label>
              <Input
                id="duration_months"
                name="duration_months"
                type="number"
                min={1}
                max={36}
                defaultValue={x.duration_months ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="url">Link lamaran</Label>
              <Input id="url" name="url" type="url" defaultValue={x.url ?? ""} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="skills">Skill (pisahkan dengan koma)</Label>
              <Input id="skills" name="skills" defaultValue={x.skills.join(", ")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="summary_id">Ringkasan</Label>
              <Textarea
                id="summary_id"
                name="summary_id"
                defaultValue={x.summary_id ?? ""}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>
        <input type="hidden" name="source_url" value={extractState.input.url ?? ""} />
        <input type="hidden" name="source_text" value={extractState.input.text ?? ""} />
        <input type="hidden" name="account" value={extractState.input.account ?? ""} />
        <input type="hidden" name="had_image" value={String(extractState.input.hadImage)} />
        {saveState.status === "error" && (
          <p className="text-destructive text-sm">{saveState.error}</p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Simpan lowongan
          </Button>
          <a href="/add" className={buttonVariants({ variant: "ghost" })}>
            Mulai ulang
          </a>
        </div>
      </form>
    );
  }

  return (
    <form action={submitExtract} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Tambah lowongan manual</CardTitle>
          <CardDescription>
            Untuk lowongan dari Instagram atau sumber lain. Isi teks dan/atau screenshot; link hanya
            disimpan, tidak dibuka.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="url">Link (opsional)</Label>
            <Input id="url" name="url" type="url" placeholder="https://www.instagram.com/p/…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="text">Teks lowongan / caption</Label>
            <Textarea id="text" name="text" rows={6} placeholder="Tempel isi lowongan di sini…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="image_input">Screenshot / poster (JPG/PNG, maks 5 MB)</Label>
            <label
              htmlFor="image_input"
              className="text-muted-foreground hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed p-3 text-sm"
            >
              <ImagePlus className="size-4" />
              {preview ? "Ganti gambar" : "Pilih gambar"}
            </label>
            <input
              id="image_input"
              name="image_input"
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              onChange={onFile}
            />
            {fileError && <p className="text-destructive text-sm">{fileError}</p>}
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Pratinjau screenshot"
                className="max-h-64 rounded-lg border object-contain"
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account">Akun sumber (opsional)</Label>
            <Input id="account" name="account" placeholder="@infolokerjatim" />
          </div>
        </CardContent>
      </Card>
      {extractState.status === "error" && (
        <p className="text-destructive text-sm">{extractState.error}</p>
      )}
      <Button type="submit" disabled={extracting}>
        {extracting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        {extracting ? "Mengekstrak…" : "Ekstrak dengan AI"}
      </Button>
    </form>
  );
}
