"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

type Item = { href: string; label: string };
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
          "text-muted-foreground hover:text-foreground flex items-center border-b-2 border-transparent text-sm",
          active && "border-foreground text-foreground font-medium",
        )}
      >
        {item.label}
      </Link>
    ) : (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "text-muted-foreground relative py-3.5 text-center text-[13px]",
          active && "text-foreground font-medium",
        )}
      >
        {active && (
          <span className="bg-signal absolute inset-x-6 top-0 h-0.5 rounded-full" aria-hidden />
        )}
        {item.label}
      </Link>
    );
  });
}

export function NavLinks(props: Props) {
  return <NavLinksView {...props} pathname={usePathname()} />;
}
