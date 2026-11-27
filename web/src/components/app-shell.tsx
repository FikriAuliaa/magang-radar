import {
  BriefcaseBusiness,
  ChartColumn,
  KanbanSquare,
  LogOut,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { NavLinks, NavLinksView } from "./nav-links";

export type NavItem = { href: string; label: string; icon: ReactNode };

export const NAV: NavItem[] = [
  { href: "/", label: "Hari ini", icon: <Sun className="size-4" /> },
  { href: "/tracker", label: "Tracker", icon: <KanbanSquare className="size-4" /> },
  { href: "/insight", label: "Insight", icon: <ChartColumn className="size-4" /> },
  { href: "/settings", label: "Pengaturan", icon: <Settings className="size-4" /> },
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
      <header className="bg-background/85 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <Link href={base || "/"} className="flex items-center gap-2 font-semibold">
            <BriefcaseBusiness className="text-primary size-5" />
            MagangRadar
          </Link>
          <nav className="ml-4 hidden gap-1 md:flex">
            <Suspense fallback={<NavLinksView items={items} variant="top" pathname={null} />}>
              <NavLinks items={items} variant="top" />
            </Suspense>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {!base && (
              <Link href="/add" className={buttonVariants({ size: "sm" })}>
                <Plus className="size-4" />
                <span className="hidden sm:inline">Tambah manual</span>
              </Link>
            )}
            {logoutAction && (
              <form action={logoutAction}>
                <Button size="sm" variant="ghost" type="submit" aria-label="Keluar">
                  <LogOut className="size-4" />
                </Button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 md:pb-10">{children}</main>
      <nav className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4">
          <Suspense fallback={<NavLinksView items={items} variant="bottom" pathname={null} />}>
            <NavLinks items={items} variant="bottom" />
          </Suspense>
        </div>
      </nav>
    </div>
  );
}
