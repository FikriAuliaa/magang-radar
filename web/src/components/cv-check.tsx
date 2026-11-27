"use client";

import { FileText, Loader2, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { analyzeCv, applyCvToProfile, type CvState } from "@/app/actions/cv";
import { Button } from "@/components/ui/button";
import { FIELDS } from "@/lib/fields";
import { Chip } from "./job-meta";
import { Score } from "./score";

const MAX_BYTES = 4 * 1024 * 1024 - 64 * 1024;
const LEVEL: Record<string, string> = {
  student: "Mahasiswa",
  fresh_graduate: "Lulusan baru",
  junior: "Junior",
  experienced: "Berpengalaman",
};

export function CvCheck() {
  const [state, action, analyzing] = useActionState<CvState, FormData>(analyzeCv, {
    status: "idle",
  });
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [applying, startApply] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const f = e.target.files?.[0];
    if (!f) return setFileName(null);
    if (f.type !== "application/pdf") return setFileError("CV harus berformat PDF.");
    if (f.size > MAX_BYTES) return setFileError("Ukuran CV maksimal 4 MB.");
    setFileName(f.name);
    formRef.current?.requestSubmit();
  }

  const apply = () =>
    startApply(async () => {
      if (state.status !== "ok") return;
      try {
        const r = await applyCvToProfile({
          skills: state.skills,
          fields: state.analysis.fields,
          roles: state.analysis.target_roles,
        });
        toast.success(`Profil diperbarui dari CV. ${r.rescored} lowongan dinilai ulang.`);
        setTimeout(() => window.location.reload(), 800);
      } catch {
        toast.error("Gagal memperbarui profil.");
      }
    });

  return (
    <section className="bg-card space-y-4 rounded-xl border p-5">
      <div className="space-y-1">
        <h2 className="font-semibold">Cek profil dari CV</h2>
        <p className="text-muted-foreground text-sm">
          Unggah CV (PDF). AI membaca skill dan posisi yang cocok, lalu membandingkannya dengan
          lowongan yang ada. File CV tidak disimpan.
        </p>
      </div>

      <form ref={formRef} action={action}>
        <label
          htmlFor="cv"
          className="hover:border-primary hover:bg-accent/40 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 py-5 transition-colors"
        >
          <span className="bg-accent text-accent-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
            {analyzing ? (
              <Loader2 className="size-5 animate-spin" />
            ) : fileName ? (
              <FileText className="size-5" />
            ) : (
              <Upload className="size-5" />
            )}
          </span>
          <span className="text-sm">
            <span className="font-medium">
              {analyzing ? "Membaca CV…" : fileName ? fileName : "Pilih file CV"}
            </span>
            <span className="text-muted-foreground block text-xs">
              {analyzing ? "Biasanya 10–20 detik." : "PDF, maksimal 4 MB"}
            </span>
          </span>
        </label>
        <input
          id="cv"
          name="cv"
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={onFile}
          disabled={analyzing}
        />
      </form>
      {fileError && <p className="text-destructive text-sm">{fileError}</p>}
      {state.status === "error" && <p className="text-destructive text-sm">{state.error}</p>}

      {state.status === "ok" && (
        <div className="space-y-5 border-t pt-4">
          <div className="space-y-2">
            <p className="font-medium">{state.analysis.headline}</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="violet">{LEVEL[state.analysis.level] ?? state.analysis.level}</Chip>
              {state.analysis.fields.map((id) => (
                <Chip key={id} tone="sky">
                  {FIELDS.find((f) => f.id === id)?.label ?? id}
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Posisi yang cocok</h3>
              <ul className="space-y-1 text-sm">
                {state.analysis.target_roles.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Skill di CV ({state.skills.length})</h3>
              <div className="flex flex-wrap gap-1.5">
                {state.skills.map((s) => (
                  <span
                    key={s}
                    className={
                      state.newSkills.includes(s)
                        ? "rounded-md bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-xs"
                    }
                  >
                    {s}
                  </span>
                ))}
              </div>
              {state.newSkills.length > 0 && (
                <p className="text-muted-foreground text-xs">Hijau: belum ada di profilmu.</p>
              )}
            </div>
          </div>

          {state.marketGaps.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Sering diminta lowongan, belum ada di CV</h3>
              <div className="flex flex-wrap gap-1.5">
                {state.marketGaps.map((g) => (
                  <span
                    key={g.skill}
                    className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                  >
                    {g.skill} · {g.count}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Kekuatan</h3>
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {state.analysis.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Saran perbaikan CV</h3>
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {state.analysis.improvements.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {state.matches.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Lowongan yang paling cocok dengan CV ini</h3>
              <ul className="divide-y rounded-lg border">
                {state.matches.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Score value={m.score} />
                    <Link
                      href={`/jobs/${m.id}`}
                      className="hover:text-primary min-w-0 flex-1 truncate"
                    >
                      <span className="font-medium">{m.title}</span>
                      <span className="text-muted-foreground"> · {m.company ?? "-"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-accent/50 flex flex-wrap items-center gap-3 rounded-lg p-3">
            <Button onClick={apply} disabled={applying}>
              {applying && <Loader2 className="size-4 animate-spin" />}
              Terapkan ke profil
            </Button>
            <p className="text-muted-foreground text-xs">
              Menambahkan skill, bidang, dan posisi dari CV ke profilmu. Yang sudah ada tidak
              dihapus.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
