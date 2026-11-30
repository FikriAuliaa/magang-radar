"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  addInstagramAccount,
  type AddAccountState,
  checkAccount,
  deleteInstagramAccount,
  previewInstagram,
  type PreviewResult,
  runInstagramNow,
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

function RunNow({ enabled }: { enabled: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={pending || !enabled}
        onClick={() =>
          start(async () => {
            const r = await runInstagramNow();
            setMsg(r.message);
            if (r.ok) toast(r.message);
          })
        }
      >
        {pending && <Loader2 className="size-3.5 animate-spin" />}
        Ambil sekarang
      </Button>
      <span className="text-muted-foreground text-xs">
        {msg ??
          (enabled
            ? "Menjalankan pengambilan Instagram tanpa menunggu pukul 06.00."
            : "Diambil otomatis tiap pukul 06.00.")}
      </span>
    </div>
  );
}

function PreviewPanel({ result, canRunNow }: { result: PreviewResult; canRunNow: boolean }) {
  const [state, action, adding] = useActionState<AddAccountState, FormData>(
    addInstagramAccount,
    {},
  );
  if (result.kind === "invalid")
    return <p className="text-destructive text-sm">{result.message}</p>;
  if (result.kind === "post") {
    return (
      <div className="space-y-2 text-sm">
        <p>
          Ini link <span className="font-medium">satu postingan</span>. API Instagram hanya bisa
          membaca postingan lewat akun pemiliknya, jadi tempel caption-nya di Tambah manual, atau
          masukkan username akunnya di sini.
        </p>
        <Link
          href={`/add?url=${encodeURIComponent(result.url)}`}
          className="underline underline-offset-4"
        >
          Buka Tambah manual dengan link ini
        </Link>
      </div>
    );
  }
  const p = result.preview;
  if (!p.ok) {
    return (
      <p className="text-sm">
        <span className="text-signal-ink font-medium">{p.message}</span>{" "}
        <span className="text-muted-foreground">
          {p.status === "not_business" || p.status === "not_found"
            ? "Hanya akun bisnis atau kreator yang bisa dibaca lewat API resmi."
            : ""}
        </span>
      </p>
    );
  }
  return (
    <div className="space-y-3 border-l-2 pl-4">
      <div>
        <p className="font-medium">
          {p.name ?? p.username}{" "}
          <span className="text-muted-foreground font-normal">@{p.username}</span>
        </p>
        <p className="text-muted-foreground text-xs">
          <span className="font-mono">{p.followers?.toLocaleString("id-ID") ?? "?"}</span> pengikut
          · <span className="font-mono">{p.mediaCount?.toLocaleString("id-ID") ?? "?"}</span>{" "}
          postingan
        </p>
      </div>
      {p.posts.length > 0 && (
        <ul className="space-y-2">
          {p.posts.map((post, i) => (
            <li key={i} className="text-sm">
              <p className="line-clamp-2">
                {post.caption || <span className="text-muted-foreground">(tanpa caption)</span>}
              </p>
              <p className="text-muted-foreground text-xs">
                {post.timestamp ? formatDateTime(post.timestamp) : ""}
                {post.permalink && (
                  <>
                    {" · "}
                    <a
                      href={post.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-foreground"
                    >
                      lihat ↗
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      {result.alreadyAdded || state.added ? (
        <div className="space-y-2">
          <p className="text-sm">{state.message ?? `@${p.username} sudah ada di daftar.`}</p>
          {state.added && <RunNow enabled={canRunNow} />}
        </div>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="username" value={p.username} />
          <Input
            name="label"
            placeholder="label, mis. Loker Jatim (opsional)"
            className="w-64"
            autoComplete="off"
          />
          <Button type="submit" disabled={adding}>
            {adding && <Loader2 className="size-4 animate-spin" />}
            Tambahkan
          </Button>
          {state.error && <p className="text-destructive w-full text-sm">{state.error}</p>}
        </form>
      )}
    </div>
  );
}

export function InstagramAccounts({
  accounts,
  canRunNow,
}: {
  accounts: InstagramAccount[];
  canRunNow: boolean;
}) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [looking, start] = useTransition();
  const look = () =>
    start(async () => {
      setResult(await previewInstagram(input));
    });
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            look();
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setResult(null);
            }}
            placeholder="Username atau link profil, mis. instagram.com/maganginfo_"
            className="flex-1"
            autoComplete="off"
            aria-label="Username atau link Instagram"
          />
          <Button type="submit" variant="outline" disabled={looking || !input.trim()}>
            {looking && <Loader2 className="size-4 animate-spin" />}
            Lihat
          </Button>
        </form>
        {result && (
          <PreviewPanel
            key={JSON.stringify(result).slice(0, 80)}
            result={result}
            canRunNow={canRunNow}
          />
        )}
      </div>

      <div className="space-y-2">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Dibaca tiap pagi{" "}
          <span className="font-mono normal-case">{accounts.filter((a) => a.enabled).length}</span>
        </p>
        {accounts.length ? (
          <ul className="border-t">
            {accounts.map((a) => (
              <Row key={a.id} a={a} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">Belum ada akun.</p>
        )}
      </div>
      <RunNow enabled={canRunNow} />
      <p className="text-muted-foreground text-xs">
        Data diambil lewat Instagram Graph API resmi, bukan scraping. Hanya akun bisnis atau kreator
        yang bisa dibaca.
      </p>
    </div>
  );
}
