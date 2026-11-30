"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  addInstagramAccount,
  type AddAccountState,
  checkAccount,
  deleteInstagramAccount,
  setInstagramAccountEnabled,
} from "@/app/actions/instagram";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatDateTime } from "@/lib/format";
import type { InstagramAccount, InstagramTokenStatus } from "@/lib/types";

const STATUS: Record<NonNullable<InstagramAccount["lastStatus"]>, string> = {
  ok: "ok",
  not_found: "tidak ditemukan",
  not_business: "bukan akun bisnis",
  error: "error",
};

export function TokenStatus({ status }: { status: InstagramTokenStatus | null }) {
  if (!status)
    return (
      <p className="text-muted-foreground text-sm">
        Token belum pernah dicek. Pipeline akan mengeceknya di run berikutnya.
      </p>
    );
  const t = status.token;
  const bad = !t?.is_valid || status.errors.some((e) => e.includes("token"));
  return (
    <div className="space-y-1 text-sm">
      {t ? (
        <p>
          <span className={bad ? "text-signal-ink font-medium" : undefined}>
            {t.is_valid ? "Token aktif" : "Token tidak valid"}
          </span>
          <span className="text-muted-foreground">
            {" "}
            · {t.type === "PAGE" ? "Page token" : (t.type?.toLowerCase() ?? "token")},{" "}
            {t.expires_at ? `berlaku sampai ${formatDate(t.expires_at)}` : "tidak kedaluwarsa"}
            {t.data_access_expires_at &&
              `, akses data sampai ${formatDate(t.data_access_expires_at)}`}
          </span>
        </p>
      ) : (
        <p className="text-muted-foreground">Detail token tidak tersedia.</p>
      )}
      {status.warnings.map((w) => (
        <p key={w} className="text-signal-ink">
          {w}
        </p>
      ))}
      <p className="text-muted-foreground text-xs">
        Dicek {formatDateTime(status.checkedAt)}. Perbarui dengan
        pipeline/scripts/install_ig_token.sh.
      </p>
    </div>
  );
}

function Row({ a }: { a: InstagramAccount }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) =>
    start(async () => {
      try {
        await fn();
      } catch {
        toast.error("Gagal, coba lagi.");
      }
    });
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b py-2.5 text-sm">
      <a
        href={`https://www.instagram.com/${a.username}/`}
        target="_blank"
        rel="noopener noreferrer"
        className={a.enabled ? "font-medium" : "text-muted-foreground line-through"}
      >
        @{a.username}
      </a>
      {a.label && <span className="text-muted-foreground">{a.label}</span>}
      <span
        className={
          a.lastStatus && a.lastStatus !== "ok" ? "text-signal-ink" : "text-muted-foreground"
        }
      >
        {a.lastStatus ? STATUS[a.lastStatus] : "belum dicek"}
        {a.lastCheckedAt && ` · ${formatDateTime(a.lastCheckedAt)}`}
      </span>
      <span className="ml-auto flex gap-3">
        <button
          className="hover:text-foreground text-muted-foreground disabled:opacity-50"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await checkAccount(a.id, a.username);
              setResult(
                r.ok
                  ? `${r.name ?? r.username} · ${r.mediaCount ?? "?"} postingan · ${r.followers?.toLocaleString("id-ID") ?? "?"} pengikut`
                  : r.message,
              );
            })
          }
        >
          {pending ? <Loader2 className="inline size-3.5 animate-spin" /> : "Cek"}
        </button>
        <button
          className="hover:text-foreground text-muted-foreground"
          disabled={pending}
          onClick={() => run(() => setInstagramAccountEnabled(a.id, !a.enabled))}
        >
          {a.enabled ? "Nonaktifkan" : "Aktifkan"}
        </button>
        <button
          className="hover:text-destructive text-muted-foreground"
          disabled={pending}
          onClick={() => {
            if (confirm(`Hapus @${a.username} dari daftar?`))
              run(() => deleteInstagramAccount(a.id));
          }}
        >
          Hapus
        </button>
      </span>
      {result && <p className="text-muted-foreground w-full text-xs">{result}</p>}
    </li>
  );
}

export function InstagramAccounts({ accounts }: { accounts: InstagramAccount[] }) {
  const [state, action, pending] = useActionState<AddAccountState, FormData>(
    addInstagramAccount,
    {},
  );
  return (
    <div className="space-y-4">
      {accounts.length ? (
        <ul className="border-t">
          {accounts.map((a) => (
            <Row key={a.id} a={a} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">Belum ada akun.</p>
      )}
      <form action={action} className="flex flex-wrap gap-2">
        <Input
          name="username"
          placeholder="username akun, tanpa @"
          className="w-56"
          required
          autoComplete="off"
        />
        <Input name="label" placeholder="label (opsional)" className="w-40" autoComplete="off" />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Tambah
        </Button>
      </form>
      {state.error && <p className="text-destructive text-sm">{state.error}</p>}
      {state.message && <p className="text-muted-foreground text-sm">{state.message}</p>}
      <p className="text-muted-foreground text-xs">
        Hanya akun bisnis atau kreator yang bisa dibaca. Data diambil lewat Instagram Graph API
        resmi.
      </p>
    </div>
  );
}
