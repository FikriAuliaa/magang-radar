import { Plus } from "lucide-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { Logo } from "./logo";
import { NavLinks, NavLinksView } from "./nav-links";

export type NavItem = { href: string; label: string };

export const NAV: NavItem[] = [
  { href: "/", label: "Hari ini" },
  { href: "/tracker", label: "Tracker" },
  { href: "/insight", label: "Insight" },
  { href: "/settings", label: "Pengaturan" },
];

/**
 * App chrome shared by the private app and /demo. `base` prefixes nav links
 * ("" or "/demo"); `logoutAction` is omitted in demo mode.
 */
export function AppShell({
  children,
  base = "",
  banner,
  logoutAction,
}: {
  children: ReactNode;
  base?: string;
  banner?: ReactNode;
  logoutAction?: () => Promise<void>;
}) {
  const items = NAV.map((n) => ({ ...n, href: `${base}${n.href === "/" ? "" : n.href}` || "/" }));
  return (
    <div className="flex min-h-dvh flex-col">
      {banner}
      <header className="bg-background/95 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-8 px-4 sm:px-6">
          <Link href={base || "/"} aria-label="Beranda">
            <Logo />
          </Link>
          <nav className="hidden h-full gap-6 md:flex">
            <Suspense fallback={<NavLinksView items={items} variant="top" pathname={null} />}>
              <NavLinks items={items} variant="top" />
            </Suspense>
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            {!base && (
              <Link
                href="/add"
                className="hover:text-signal-ink flex items-center gap-1 font-medium"
              >
                <Plus className="size-4" />
                Tambah
              </Link>
            )}
            {logoutAction && (
              <form action={logoutAction}>
                <button type="submit" className="text-muted-foreground hover:text-foreground">
                  Keluar
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-24 sm:px-6 md:pb-16">
        {children}
      </main>
      <nav className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          <Suspense fallback={<NavLinksView items={items} variant="bottom" pathname={null} />}>
            <NavLinks items={items} variant="bottom" />
          </Suspense>
        </div>
      </nav>
    </div>
  );
}
