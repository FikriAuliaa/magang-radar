import type { ReactNode } from "react";

import { longToday } from "@/lib/format";
import type { Inbox as InboxData } from "@/lib/inbox";
import { Inbox } from "./inbox";

/** "Hari ini", shared by / and /demo. */
export function TodayView({
  intro,
  filters,
  inbox,
  empty,
  hrefBase,
  interactive,
  aside,
  banner,
}: {
  intro: ReactNode;
  filters: ReactNode;
  inbox: InboxData;
  empty: ReactNode;
  hrefBase: string;
  interactive: boolean;
  aside?: ReactNode;
  banner?: ReactNode;
}) {
  const nothing = !inbox.featured.length && !inbox.groups.length && !inbox.low.length;
  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_14rem]">
      <div className="max-w-3xl min-w-0 space-y-6">
        {banner}
        <header className="space-y-1">
          <p className="text-muted-foreground text-sm first-letter:uppercase">{longToday()}</p>
          {intro}
        </header>
        {filters}
        {nothing ? (
          <div className="text-muted-foreground border-t pt-6 text-sm">{empty}</div>
        ) : (
          <Inbox inbox={inbox} hrefBase={hrefBase} interactive={interactive} />
        )}
      </div>
      {aside}
    </div>
  );
}
