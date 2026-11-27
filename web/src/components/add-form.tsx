"use client";

import { Check, ImagePlus, Loader2, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useRef, useState } from "react";

import { type ExtractState, extractManual, type SaveState, saveManual } from "@/app/actions/add";
import { Button, buttonVariants } from "@/components/ui/button";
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
const selectClass = "border-input bg-background h-9 w-full rounded-lg border px-2.5 text-sm";

function Steps({ step }: { step: 1 | 2 }) {
  const items = ["Tempel lowongan", "Periksa & simpan"];
  return (
    <ol className="text-muted-foreground flex items-center gap-3 text-sm">
      {items.map((label, i) => {
        const n = (i + 1) as 1 | 2;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span className="bg-border h-px w-6" aria-hidden />}
            <span
              className={
                current
                  ? "bg-primary text-primary-foreground flex size-5 items-center justify-center rounded-full text-xs"
                  : done
                    ? "bg-accent text-accent-foreground flex size-5 items-center justify-center rounded-full"
                    : "flex size-5 items-center justify-center rounded-full border text-xs"
              }
            >
              {done ? <Check className="size-3" /> : n}
            </span>
            <span className={current ? "text-foreground font-medium" : undefined}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
  wide,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-t pt-5">{children}</div>;
}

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
  const fileInput = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const f = e.target.files?.[0];
    imageRef.current = null;
    setPreview(null);
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) return setFileError("Hanya JPG atau PNG.");
    if (f.size > MAX_BYTES) return setFileError("Ukuran maksimal 5 MB.");
    try {
      imageRef.current = await downscale(f);
    } catch {
      imageRef.current = f;
    }
    setPreview(URL.createObjectURL(imageRef.current));
  }

  function clearImage() {
    imageRef.current = null;
    setPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function submitExtract(formData: FormData) {
    formData.delete("image_input");
    if (imageRef.current) formData.set("image", imageRef.current);
    return extractAction(formData);
  }

  if (saveState.status === "ok") {
    return (
      <div className="bg-card space-y-4 rounded-xl border p-5 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {saveState.merged ? "Sudah ada, sumbernya ditambahkan" : "Lowongan tersimpan"}
        </h1>
        <p className="text-muted-foreground">
          {saveState.merged
            ? "Lowongan yang sama sudah ada sebelumnya, jadi tidak dibuat dobel. Sumber ini dicatat di detailnya."
            : "Sudah dinilai dan muncul di halaman Hari ini."}
        </p>
        <div className="flex gap-2">
          <Link href={`/jobs/${saveState.jobId}`} className={buttonVariants()}>
            Lihat lowongan
          </Link>
          <a href="/add" className={buttonVariants({ variant: "outline" })}>
            Tambah yang lain
          </a>
        </div>
      </div>
    );
  }

  if (extractState.status === "ok") {
    const x = extractState.extracted;
    return (
      <form action={saveAction} className="bg-card space-y-6 rounded-xl border p-5 sm:p-6">
        <div className="space-y-3">
          <Steps step={2} />
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Periksa dulu sebelum disimpan
          </h1>
          <p className="text-muted-foreground text-sm">
            Ini hasil bacaan AI. Kosongkan yang tidak disebut di lowongan, perbaiki yang keliru.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Judul" htmlFor="title" wide>
            <Input id="title" name="title" defaultValue={x.title} required />
          </Field>
          <Field label="Perusahaan" htmlFor="company">
            <Input id="company" name="company" defaultValue={x.company ?? ""} />
          </Field>
          <Field label="Lokasi" htmlFor="location">
            <Input id="location" name="location" defaultValue={x.location ?? ""} />
          </Field>
          <Field label="Jenis" htmlFor="work_type">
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
          </Field>
          <Field label="Deadline" htmlFor="deadline">
            <Input id="deadline" name="deadline" type="date" defaultValue={x.deadline ?? ""} />
          </Field>
          {(
            [
              ["is_remote", "Remote", x.is_remote],
              ["is_paid", "Berbayar", x.is_paid],
            ] as const
          ).map(([name, label, v]) => (
            <Field key={name} label={label} htmlFor={name}>
              <select id={name} name={name} defaultValue={triValue(v)} className={selectClass}>
                <option value="">Tidak disebut</option>
                <option value="true">Ya</option>
                <option value="false">Tidak</option>
              </select>
            </Field>
          ))}
          <Field label="Durasi (bulan)" htmlFor="duration_months">
            <Input
              id="duration_months"
              name="duration_months"
              type="number"
              min={1}
              max={36}
              defaultValue={x.duration_months ?? ""}
            />
          </Field>
          <Field label="Link lamaran" htmlFor="url">
            <Input id="url" name="url" type="url" defaultValue={x.url ?? ""} />
          </Field>
          <Field label="Skill" htmlFor="skills" hint="Pisahkan dengan koma." wide>
            <Input id="skills" name="skills" defaultValue={x.skills.join(", ")} />
          </Field>
          <Field label="Ringkasan" htmlFor="summary_id" wide>
            <Textarea
              id="summary_id"
              name="summary_id"
              defaultValue={x.summary_id ?? ""}
              rows={3}
            />
          </Field>
        </div>
        <input type="hidden" name="source_url" value={extractState.input.url ?? ""} />
        <input type="hidden" name="source_text" value={extractState.input.text ?? ""} />
        <input type="hidden" name="account" value={extractState.input.account ?? ""} />
        <input type="hidden" name="had_image" value={String(extractState.input.hadImage)} />
        {saveState.status === "error" && (
          <p className="text-destructive text-sm">{saveState.error}</p>
        )}
        <Footer>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Simpan lowongan
          </Button>
          <a href="/add" className={buttonVariants({ variant: "ghost" })}>
            Batal
          </a>
        </Footer>
      </form>
    );
  }

  return (
    <form action={submitExtract} className="bg-card space-y-6 rounded-xl border p-5 sm:p-6">
      <div className="space-y-3">
        <Steps step={1} />
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tambah lowongan</h1>
        <p className="text-muted-foreground text-sm">
          Untuk lowongan dari Instagram, grup, atau tempat lain yang tidak masuk otomatis. Tempel
          teksnya, unggah posternya, atau keduanya. AI akan mengisi detailnya dan kamu bisa
          memeriksanya dulu.
        </p>
      </div>
      <div className="space-y-4">
        <Field label="Teks lowongan" htmlFor="text">
          <Textarea
            id="text"
            name="text"
            rows={7}
            placeholder="Tempel caption atau isi lowongan di sini"
          />
        </Field>
        <Field
          label="Poster atau screenshot"
          htmlFor="image_input"
          hint="JPG atau PNG, maksimal 5 MB."
        >
          {preview ? (
            <div className="relative w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview}
                alt="Pratinjau poster"
                className="max-h-72 rounded-lg border object-contain"
              />
              <button
                type="button"
                onClick={clearImage}
                className="bg-background/90 absolute top-2 right-2 rounded-full border p-1"
                aria-label="Hapus gambar"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <label
              htmlFor="image_input"
              className="text-muted-foreground hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm"
            >
              <ImagePlus className="size-4" />
              Pilih gambar
            </label>
          )}
          <input
            ref={fileInput}
            id="image_input"
            name="image_input"
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            onChange={onFile}
          />
          {fileError && <p className="text-destructive text-sm">{fileError}</p>}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Link postingan"
            htmlFor="url"
            hint="Opsional. Hanya disimpan, tidak dibuka."
          >
            <Input id="url" name="url" type="url" placeholder="https://instagram.com/p/…" />
          </Field>
          <Field label="Akun sumber" htmlFor="account" hint="Opsional.">
            <Input id="account" name="account" placeholder="@infolokerjatim" />
          </Field>
        </div>
      </div>
      {extractState.status === "error" && (
        <p className="text-destructive text-sm">{extractState.error}</p>
      )}
      <Footer>
        <Button type="submit" disabled={extracting}>
          {extracting && <Loader2 className="size-4 animate-spin" />}
          {extracting ? "Membaca lowongan…" : "Tambah lowongan"}
        </Button>
        <p className="text-muted-foreground text-xs">
          {extracting ? "Biasanya 5–10 detik." : "Kamu akan memeriksa hasilnya sebelum disimpan."}
        </p>
      </Footer>
    </form>
  );
}
