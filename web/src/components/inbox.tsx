"use client";

import { Bookmark, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { dismissJob, saveJob } from "@/app/actions/jobs";
import { cleanTitle, shortPlace } from "@/lib/format";
import type { Inbox as InboxData } from "@/lib/inbox";
import type { JobListItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { JobMeta, MatchLine } from "./job-meta";
import { Score } from "./score";

type Props = {
  inbox: InboxData;
  hrefBase: string;
  /** false in demo mode: no save/dismiss, no shortcuts that mutate. */
  interactive: boolean;
};

function Row({
  job,
  href,
  featured,
  selected,
  interactive,
  onSelect,
  onSave,
  onDismiss,
}: {
  job: JobListItem;
  href: string;
  featured: boolean;
  selected: boolean;
  interactive: boolean;
  onSelect: () => void;
  onSave: () => void;
  onDismiss: () => void;
}) {
  const place = shortPlace(job.location);
  return (
    <li
      data-job={job.id}
      onMouseEnter={onSelect}
      className={cn(
        "group relative flex gap-4 border-b px-1 py-3.5 last:border-b-0 sm:px-3",
        selected && "bg-muted/70",
        featured && "py-4",
      )}
    >
      {selected && (
        <span className="bg-signal absolute inset-y-2 left-0 w-0.5 rounded-full" aria-hidden />
      )}
      <Score
        value={job.score}
        className={cn("w-8 shrink-0 text-right", featured ? "pt-0.5 text-lg" : "pt-px text-sm")}
      />
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className={cn(
            "leading-snug [overflow-wrap:anywhere] hover:underline",
            featured ? "text-base font-semibold" : "font-medium",
          )}
        >
          {cleanTitle(job.title)}
        </Link>
        <p className="text-muted-foreground mt-0.5 truncate text-sm">
          {job.company ?? "Perusahaan tidak disebut"}
          {place && ` · ${place}`}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          <JobMeta job={job} />
          <MatchLine matched={job.matchedSkills} />
          {job.igPost && <IgLabel post={job.igPost} />}
        </p>
      </div>
      {interactive && (
        <div
          className={cn(
            "flex shrink-0 items-start gap-0.5 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100",
            selected && "sm:opacity-100",
          )}
        >
          <button
            onClick={onDismiss}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1.5"
            aria-label={`Lewati ${job.title}`}
            title="Lewati (x)"
          >
            <X className="size-4" />
          </button>
          <button
            onClick={onSave}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1.5"
            aria-label={`Simpan ${job.title}`}
            title="Simpan (s)"
          >
            <Bookmark className="size-4" />
          </button>
        </div>
      )}
    </li>
  );
}

function IgLabel({ post }: { post: NonNullable<JobListItem["igPost"]> }) {
  const label = `Instagram · @${post.username}`;
  return post.url ? (
    <a
      href={post.url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-muted-foreground hover:text-foreground"
    >
      {label} ↗
    </a>
  ) : (
    <span className="text-muted-foreground">{label}</span>
  );
}

function SectionLabel({ children, count }: { children: React.ReactNode; count: number }) {
  return (
    <h2 className="text-muted-foreground mt-8 mb-1 flex items-baseline gap-2 text-xs font-medium tracking-wide uppercase first:mt-0">
      {children}
      <span className="font-mono normal-case">{count}</span>
    </h2>
  );
}

export function Inbox({ inbox, hrefBase, interactive }: Props) {
  const router = useRouter();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [showLow, setShowLow] = useState(false);
  const [selected, setSelected] = useState(0);
  const [, start] = useTransition();

  const visible = useMemo(() => {
    const keep = (j: JobListItem) => !removed.has(j.id);
    return {
      featured: inbox.featured.filter(keep),
      groups: inbox.groups
        .map((g) => ({ ...g, jobs: g.jobs.filter(keep) }))
        .filter((g) => g.jobs.length),
      low: inbox.low.filter(keep),
    };
  }, [inbox, removed]);
  const order = useMemo(
    () => [
      ...visible.featured,
      ...visible.groups.flatMap((g) => g.jobs),
      ...(showLow ? visible.low : []),
    ],
    [visible, showLow],
  );
  const indexOf = (id: string) => order.findIndex((j) => j.id === id);

  const act = useCallback(
    (job: JobListItem, kind: "save" | "dismiss") => {
      setRemoved((r) => new Set(r).add(job.id));
      start(async () => {
        try {
          await (kind === "save" ? saveJob(job.id) : dismissJob(job.id));
          toast(kind === "save" ? `Disimpan: ${cleanTitle(job.title)}` : "Dilewati");
        } catch {
          setRemoved((r) => {
            const n = new Set(r);
            n.delete(job.id);
            return n;
          });
          toast.error("Gagal, coba lagi.");
        }
      });
    },
    [start],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        t.closest("input, textarea, select, [contenteditable]")
      )
        return;
      const job = order[selected];
      const move = (d: number) => {
        e.preventDefault();
        const next = Math.max(0, Math.min(order.length - 1, selected + d));
        setSelected(next);
        document
          .querySelector(`[data-job="${order[next]?.id}"]`)
          ?.scrollIntoView({ block: "nearest" });
      };
      if (e.key === "j" || e.key === "ArrowDown") move(1);
      else if (e.key === "k" || e.key === "ArrowUp") move(-1);
      else if (!job) return;
      else if (e.key === "Enter") router.push(`${hrefBase}${job.id}`);
      else if (e.key === "o" && job.url) window.open(job.url, "_blank", "noopener");
      else if (interactive && e.key === "s") act(job, "save");
      else if (interactive && e.key === "x") act(job, "dismiss");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, selected, interactive, hrefBase, router, act]);

  const row = (job: JobListItem, featured = false) => (
    <Row
      key={job.id}
      job={job}
      href={`${hrefBase}${job.id}`}
      featured={featured}
      selected={order[selected]?.id === job.id}
      interactive={interactive}
      onSelect={() => setSelected(Math.max(0, indexOf(job.id)))}
      onSave={() => act(job, "save")}
      onDismiss={() => act(job, "dismiss")}
    />
  );

  if (!order.length && !visible.low.length) return null;
  return (
    <div>
      {visible.featured.length > 0 && (
        <section>
          <SectionLabel count={visible.featured.length}>Paling cocok</SectionLabel>
          <ul className="border-foreground/80 border-t-2">
            {visible.featured.map((j) => row(j, true))}
          </ul>
        </section>
      )}
      {visible.groups.map((g) => (
        <section key={g.label}>
          <SectionLabel count={g.jobs.length}>{g.label}</SectionLabel>
          <ul className="border-t">{g.jobs.map((j) => row(j))}</ul>
        </section>
      ))}
      {visible.low.length > 0 && (
        <section className="mt-8">
          {showLow ? (
            <>
              <SectionLabel count={visible.low.length}>Kurang cocok</SectionLabel>
              <ul className="border-t">{visible.low.map((j) => row(j))}</ul>
            </>
          ) : (
            <button
              onClick={() => setShowLow(true)}
              className="text-muted-foreground hover:text-foreground text-sm underline underline-offset-4"
            >
              Tampilkan {visible.low.length} lowongan yang kurang cocok
            </button>
          )}
        </section>
      )}
      <p className="text-muted-foreground mt-10 hidden text-xs sm:block lg:hidden">
        <kbd className="font-mono">j</kbd>/<kbd className="font-mono">k</kbd> pindah ·{" "}
        <kbd className="font-mono">enter</kbd> buka detail · <kbd className="font-mono">o</kbd> buka
        lowongan
        {interactive && (
          <>
            {" "}
            · <kbd className="font-mono">s</kbd> simpan · <kbd className="font-mono">x</kbd> lewati
          </>
        )}
      </p>
    </div>
  );
}
