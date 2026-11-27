import { ChartColumn, KanbanSquare, LogOut, Plus, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { NavLinks, NavLinksView } from "./nav-links";

export type NavItem = { href: string; label: string; icon: ReactNode };

export const NAV: NavItem[] = [
  { href: "/", label: "Hari ini", icon: <Sun className="size-[18px]" /> },
  { href: "/tracker", label: "Tracker", icon: <KanbanSquare className="size-[18px]" /> },
  { href: "/insight", label: "Insight", icon: <ChartColumn className="size-[18px]" /> },
  { href: "/settings", label: "Pengaturan", icon: <Settings className="size-[18px]" /> },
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
      <header className="bg-background/90 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-6 px-4">
          <Link href={base || "/"} className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="bg-primary size-2.5 rounded-full" aria-hidden />
            MagangRadar
          </Link>
          <nav className="hidden gap-1 md:flex">
            <Suspense fallback={<NavLinksView items={items} variant="top" pathname={null} />}>
              <NavLinks items={items} variant="top" />
            </Suspense>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {!base && (
              <Link href="/add" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Plus className="size-4" />
                Tambah
              </Link>
            )}
            {logoutAction && (
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="text-muted-foreground hover:text-foreground inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-sm"
                  aria-label="Keluar"
                >
                  <LogOut className="size-4" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-24 md:pb-12">{children}</main>
      <nav className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4">
          <Suspense fallback={<NavLinksView items={items} variant="bottom" pathname={null} />}>
            <NavLinks items={items} variant="bottom" />
          </Suspense>
        </div>
      </nav>
    </div>
  );
}
