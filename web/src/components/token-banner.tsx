import Link from "next/link";

import type { InstagramTokenStatus } from "@/lib/types";

/** Shown on Hari ini when the last run reported a bad or soon-expiring Instagram token. */
export function TokenBanner({ status }: { status: InstagramTokenStatus | null }) {
  if (!status) return null;
  const invalid = status.token
    ? !status.token.is_valid
    : status.errors.some((e) => e.includes("token"));
  if (!invalid && !status.warnings.length) return null;
  return (
    <div className="border-signal bg-accent text-accent-foreground rounded-md border-l-2 px-4 py-3 text-sm">
      <p className="font-medium">
        {invalid ? "Token Instagram tidak valid, jadi Instagram tidak dibaca." : status.warnings[0]}
      </p>
      <p className="mt-1">
        Buat token baru di Graph API Explorer, perpanjang di Access Token Debugger, taruh di
        pipeline/.env sebagai IG_ACCESS_TOKEN, lalu jalankan{" "}
        <code className="font-mono text-xs">pipeline/scripts/install_ig_token.sh</code>.{" "}
        <Link href="/settings" className="underline underline-offset-4">
          Detail di Pengaturan
        </Link>
      </p>
    </div>
  );
}
