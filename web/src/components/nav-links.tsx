"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: ReactNode };
type Props = { items: Item[]; variant: "top" | "bottom" };

/** Pure renderer; `pathname` null renders without an active item (Suspense fallback). */
export function NavLinksView({ items, variant, pathname }: Props & { pathname: string | null }) {
  const root = items[0]?.href;
  return items.map((item) => {
    const active =
      pathname !== null &&
      (item.href === root
        ? pathname === root || pathname.startsWith(`${root === "/" ? "" : root}/jobs`)
        : pathname.startsWith(item.href));
    return variant === "top" ? (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "text-muted-foreground hover:text-foreground rounded-md px-3 py-1.5 text-sm transition-colors",
          active && "bg-accent text-accent-foreground font-medium",
        )}
      >
        {item.label}
      </Link>
    ) : (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "text-muted-foreground flex flex-col items-center gap-1 py-2 text-[11px]",
          active && "text-primary font-medium",
        )}
      >
        {item.icon}
        {item.label}
      </Link>
    );
  });
}

export function NavLinks(props: Props) {
  return <NavLinksView {...props} pathname={usePathname()} />;
}
