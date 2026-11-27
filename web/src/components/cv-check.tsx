"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { analyzeCv, applyCvToProfile, type CvState } from "@/app/actions/cv";
import { Button } from "@/components/ui/button";
import { cleanTitle } from "@/lib/format";
import { FIELDS } from "@/lib/fields";
import { Score } from "./score";

const MAX_BYTES = 4 * 1024 * 1024 - 64 * 1024;

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
        {title}
      </p>
      <ol className="space-y-1 text-sm">
        {items.slice(0, 3).map((s, i) => (
          <li key={s} className="flex gap-2">
            <span className="text-muted-foreground font-mono">{i + 1}.</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Upload a CV (PDF) and read it against the profile and current openings. */
export function CvCheck() {
  const [state, action, analyzing] = useActionState<CvState, FormData>(analyzeCv, {
    status: "idle",
  });
  const [fileError, setFileError] = useState<string | null>(null);
  const [applying, startApply] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type !== "application/pdf") return setFileError("Harus PDF.");
    if (f.size > MAX_BYTES) return setFileError("Maksimal 4 MB.");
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
        toast(`Profil diperbarui, ${r.rescored} lowongan dinilai ulang.`);
        setTimeout(() => window.location.reload(), 700);
      } catch {
        toast.error("Gagal memperbarui profil.");
      }
    });

  return (
    <div className="space-y-5">
      <form ref={formRef} action={action} className="flex flex-wrap items-center gap-3">
        <label className="border-input hover:border-foreground inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium">
          {analyzing && <Loader2 className="size-4 animate-spin" />}
          {analyzing ? "Membaca CV…" : state.status === "ok" ? "Unggah CV lain" : "Unggah CV (PDF)"}
          <input
            name="cv"
            type="file"
            accept="application/pdf"
            className="sr-only"
            onChange={onFile}
            disabled={analyzing}
          />
        </label>
        <span className="text-muted-foreground text-xs">File tidak disimpan.</span>
      </form>
      {(fileError || state.status === "error") && (
        <p className="text-destructive text-sm">
          {fileError ?? (state.status === "error" ? state.error : "")}
        </p>
      )}

      {state.status === "ok" && (
        <div className="space-y-5">
          <div className="space-y-1.5 text-sm">
            <p className="text-[15px]">{state.analysis.headline}</p>
            <p className="text-muted-foreground">
              Cocok untuk{" "}
              <span className="text-foreground">{state.analysis.target_roles.join(", ")}</span>
              {state.analysis.fields.length > 0 && (
                <>
                  {" "}
                  di bidang{" "}
                  {state.analysis.fields
                    .map((id) => FIELDS.find((f) => f.id === id)?.label ?? id)
                    .join(" dan ")}
                </>
              )}
              .
            </p>
          </div>

          <p className="text-sm">
            <span className="text-muted-foreground">Skill yang terbaca: </span>
            {state.skills.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                {s}
                {state.newSkills.includes(s) && (
                  <span className="text-signal-ink text-xs"> baru</span>
                )}
              </span>
            ))}
          </p>

          {state.marketGaps.length > 0 && (
            <p className="text-sm">
              <span className="text-muted-foreground">
                Sering diminta lowongan tapi belum ada di CV:{" "}
              </span>
              {state.marketGaps.slice(0, 6).map((g, i) => (
                <span key={g.skill}>
                  {i > 0 && ", "}
                  {g.skill}{" "}
                  <span className="text-muted-foreground font-mono text-xs">{g.count}</span>
                </span>
              ))}
            </p>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <List title="Yang menonjol" items={state.analysis.strengths} />
            <List title="Bisa diperbaiki" items={state.analysis.improvements} />
          </div>

          {state.matches.length > 0 && (
            <div>
              <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
                Paling cocok dengan CV ini
              </p>
              <ul className="border-t">
                {state.matches.map((m) => (
                  <li key={m.id} className="flex items-baseline gap-3 border-b py-2 text-sm">
                    <Score value={m.score} className="w-8 text-right" />
                    <Link href={`/jobs/${m.id}`} className="min-w-0 truncate hover:underline">
                      {cleanTitle(m.title)}{" "}
                      <span className="text-muted-foreground">· {m.company ?? "-"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={apply} disabled={applying}>
              {applying && <Loader2 className="size-4 animate-spin" />}
              Pakai untuk profil
            </Button>
            <span className="text-muted-foreground text-xs">
              Menambah skill dan bidang; yang sudah ada tidak dihapus.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
