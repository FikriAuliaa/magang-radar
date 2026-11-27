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

export const SOURCE_LABELS: Record<string, string> = {
  "gmail-job-alerts": "Email alert",
  greenhouse: "Greenhouse",
  lever: "Lever",
  manual: "Manual",
  instagram: "Instagram",
};
export const sourceLabel = (s: string) => SOURCE_LABELS[s] ?? s;

const COUNTRY_LABELS: Record<string, string> = {
  Indonesia: "Indonesia",
  Singapore: "Singapura",
  Malaysia: "Malaysia",
  Thailand: "Thailand",
  Philippines: "Filipina",
  Vietnam: "Vietnam",
  India: "India",
  Japan: "Jepang",
  China: "Tiongkok",
  "Hong Kong": "Hong Kong",
  Taiwan: "Taiwan",
  "South Korea": "Korea Selatan",
  Australia: "Australia",
  "New Zealand": "Selandia Baru",
  "United States": "Amerika Serikat",
  "United Kingdom": "Inggris",
  Ireland: "Irlandia",
  Germany: "Jerman",
  France: "Prancis",
  Netherlands: "Belanda",
  Spain: "Spanyol",
  Poland: "Polandia",
  Canada: "Kanada",
  "United Arab Emirates": "Uni Emirat Arab",
  Qatar: "Qatar",
  "Saudi Arabia": "Arab Saudi",
  Brazil: "Brasil",
  Mexico: "Meksiko",
};
export const countryLabel = (c: string) => COUNTRY_LABELS[c] ?? c;

/** "deadline besok", "deadline 5 hari lagi", "deadline lewat" — or null when far/unknown. */
export function deadlineHint(deadline: string | null, now = new Date()): string | null {
  const d = daysUntil(deadline, now);
  if (d === null) return null;
  if (d < 0) return "deadline lewat";
  if (d === 0) return "deadline hari ini";
  if (d === 1) return "deadline besok";
  if (d <= 7) return `deadline ${d} hari lagi`;
  return null;
}

export function scoreTone(score: number): string {
  if (score >= 70) return "text-emerald-700 dark:text-emerald-400";
  if (score >= 50) return "text-amber-700 dark:text-amber-400";
  return "text-muted-foreground";
}

const KEEP_UPPER = new Set([
  "IT",
  "AI",
  "ML",
  "UI",
  "UX",
  "QA",
  "HR",
  "BI",
  "SQL",
  "API",
  "AWS",
  "GCP",
  "ERP",
  "IOT",
  "NOC",
  "SEO",
  "CRM",
  "PT",
  "CV",
  "BKK",
  "ETL",
  "LLM",
  "NLP",
  "DKV",
  "PHD",
  "SRE",
  "GIS",
  "RPA",
]);

/**
 * Display-only clean-up of scraped titles: drops leading "[Program 2027]" tags, tames
 * ALL-CAPS words, collapses whitespace. "[Cooperative Internship 2027] DATA ANALYST BKK"
 * -> "Data Analyst BKK".
 */
export function cleanTitle(title: string): string {
  let t = title
    .replace(/^\s*(\[[^\]]*\]\s*)+/, "")
    .replace(/\s+/g, " ")
    .trim();
  const letters = t.replace(/[^A-Za-z]/g, "");
  const upper = t.replace(/[^A-Z]/g, "").length;
  // Only tame titles that shout (mostly capitals); mixed-case titles keep their acronyms.
  if (letters.length > 3 && upper / letters.length > 0.6) {
    t = t.replace(/[A-Za-z0-9]+/g, (w) =>
      KEEP_UPPER.has(w.toUpperCase()) || w.length <= 2
        ? w.toUpperCase()
        : w[0].toUpperCase() + w.slice(1).toLowerCase(),
    );
  }
  return t || title;
}

/** "Surabaya, Jawa Timur" -> "Surabaya"; "Remote - Asia" stays. */
export function shortPlace(location: string | null): string | null {
  if (!location) return null;
  const first = location
    .split(/[;,]/)[0]
    .replace(/\((?:di kantor|jarak jauh|gabungan|hibrid)\)/i, "")
    .trim();
  return first || location;
}

/** WIB day bucket for grouping: "Hari ini", "Kemarin", or "Senin, 24 Nov". */
export function dayLabel(iso: string, now = new Date()): string {
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
  const day = fmt(new Date(iso));
  if (day === fmt(now)) return "Hari ini";
  if (day === fmt(new Date(now.getTime() - 86_400_000))) return "Kemarin";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function longToday(now = new Date()): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}
