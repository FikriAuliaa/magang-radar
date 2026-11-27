const TZ = "Asia/Jakarta";

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const date =
    typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
      ? new Date(`${d}T00:00:00+07:00`)
      : new Date(d);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Whole days from today (WIB) until a YYYY-MM-DD date; negative if past. */
export function daysUntil(deadline: string | null | undefined, now = new Date()): number | null {
  if (!deadline) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
  return Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
}

export function relativeDays(d: Date | string, now = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(d).getTime()) / 86_400_000);
  if (days <= 0) return "hari ini";
  if (days === 1) return "kemarin";
  return `${days} hari lalu`;
}

export const STAGE_LABELS = {
  saved: "Disimpan",
  applied: "Dilamar",
  interview: "Interview",
  offer: "Offer",
  rejected: "Ditolak",
} as const;

export const WORK_TYPE_LABELS = {
  internship: "Magang",
  fulltime: "Full-time",
  parttime: "Part-time",
  contract: "Kontrak",
  unknown: "Tidak diketahui",
} as const;

export const RUN_STATUS_LABELS = {
  running: "Berjalan",
  success: "Sukses",
  partial: "Sebagian",
  failed: "Gagal",
} as const;
