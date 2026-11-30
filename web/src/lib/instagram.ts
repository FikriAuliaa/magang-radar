import "server-only";

/** Business Discovery lookup for the Pengaturan "Cek akun" button. Official Graph API only. */

export const USERNAME_RE = /^[a-z0-9._]{1,30}$/;
export const normalizeUsername = (raw: string) => raw.trim().replace(/^@/, "").toLowerCase();

const redact = (s: string) => s.replace(/(access_token=)[^&\s"']+/g, "$1<redacted>");

export type AccountCheck =
  | {
      ok: true;
      username: string;
      name: string | null;
      followers: number | null;
      mediaCount: number | null;
    }
  | { ok: false; status: "not_found" | "not_business" | "error" | "token"; message: string };

export async function checkInstagramAccount(username: string): Promise<AccountCheck> {
  const igUser = process.env.IG_USER_ID;
  const token = process.env.IG_ACCESS_TOKEN;
  const version = process.env.GRAPH_API_VERSION || "v27.0";
  if (!igUser || !token)
    return { ok: false, status: "error", message: "IG_USER_ID / IG_ACCESS_TOKEN belum diatur." };
  const url = new URL(`https://graph.facebook.com/${version}/${igUser}`);
  url.searchParams.set(
    "fields",
    `business_discovery.username(${username}){username,name,followers_count,media_count}`,
  );
  url.searchParams.set("access_token", token);
  let body: {
    business_discovery?: Record<string, unknown>;
    error?: { code?: number; message?: string };
  };
  try {
    body = await (await fetch(url, { cache: "no-store" })).json();
  } catch (err) {
    return {
      ok: false,
      status: "error",
      message: redact(`Gagal menghubungi Graph API: ${(err as Error).message}`),
    };
  }
  if (body.error) {
    const msg = redact(body.error.message ?? "");
    const m = msg.toLowerCase();
    if (body.error.code === 190)
      return {
        ok: false,
        status: "token",
        message: "Token Instagram tidak valid atau kedaluwarsa.",
      };
    if (
      body.error.code === 110 ||
      m.includes("invalid user") ||
      m.includes("cannot find user") ||
      m.includes("does not exist")
    )
      return { ok: false, status: "not_found", message: "Akun tidak ditemukan." };
    if (m.includes("business") || m.includes("creator") || m.includes("professional"))
      return {
        ok: false,
        status: "not_business",
        message: "Bukan akun bisnis/kreator, jadi tidak bisa dibaca lewat API.",
      };
    return { ok: false, status: "error", message: msg || "Error tidak dikenal." };
  }
  const bd = body.business_discovery ?? {};
  return {
    ok: true,
    username: String(bd.username ?? username),
    name: (bd.name as string) ?? null,
    followers: (bd.followers_count as number) ?? null,
    mediaCount: (bd.media_count as number) ?? null,
  };
}

const RESERVED = new Set([
  "p",
  "reel",
  "reels",
  "tv",
  "stories",
  "explore",
  "accounts",
  "direct",
  "about",
  "developer",
]);

export type ParsedInstagramInput =
  | { kind: "profile"; username: string }
  | { kind: "post"; url: string }
  | { kind: "invalid"; message: string };

/**
 * Understand what the user pasted: "@user", "user", a profile URL, or a post/reel URL.
 * Post URLs cannot be read through Business Discovery without the owner's username.
 */
export function parseInstagramInput(raw: string): ParsedInstagramInput {
  const text = raw.trim();
  if (!text) return { kind: "invalid", message: "Isi username atau link profil." };
  if (/instagram\.com|instagr\.am/i.test(text)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return { kind: "invalid", message: "Link tidak valid." };
    }
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (!first) return { kind: "invalid", message: "Link tidak menunjuk ke profil." };
    if (["p", "reel", "reels", "tv"].includes(first.toLowerCase()) && second) {
      return { kind: "post", url: `https://www.instagram.com/${first.toLowerCase()}/${second}/` };
    }
    if (RESERVED.has(first.toLowerCase()))
      return { kind: "invalid", message: "Link ini bukan link profil." };
    const username = normalizeUsername(first);
    return USERNAME_RE.test(username)
      ? { kind: "profile", username }
      : { kind: "invalid", message: "Username di link tidak valid." };
  }
  const username = normalizeUsername(text);
  return USERNAME_RE.test(username)
    ? { kind: "profile", username }
    : { kind: "invalid", message: "Username hanya boleh huruf, angka, titik, dan garis bawah." };
}

export type InstagramPreview =
  | {
      ok: true;
      username: string;
      name: string | null;
      followers: number | null;
      mediaCount: number | null;
      posts: {
        caption: string;
        permalink: string | null;
        timestamp: string | null;
        mediaType: string | null;
      }[];
    }
  | { ok: false; status: "not_found" | "not_business" | "error" | "token"; message: string };

/** Account info plus its latest captions, so the user can judge it before adding. */
export async function previewInstagramAccount(
  username: string,
  limit = 5,
): Promise<InstagramPreview> {
  const base = await checkInstagramAccount(username);
  if (!base.ok) return base;
  const igUser = process.env.IG_USER_ID!;
  const token = process.env.IG_ACCESS_TOKEN!;
  const version = process.env.GRAPH_API_VERSION || "v27.0";
  const url = new URL(`https://graph.facebook.com/${version}/${igUser}`);
  url.searchParams.set(
    "fields",
    `business_discovery.username(${username}){media.limit(${limit}){caption,permalink,timestamp,media_type}}`,
  );
  url.searchParams.set("access_token", token);
  let posts: {
    caption: string;
    permalink: string | null;
    timestamp: string | null;
    mediaType: string | null;
  }[] = [];
  try {
    const body = await (await fetch(url, { cache: "no-store" })).json();
    const data = (body?.business_discovery?.media?.data ?? []) as Record<string, string>[];
    posts = data.map((m) => ({
      caption: (m.caption ?? "").trim(),
      permalink: m.permalink ?? null,
      timestamp: m.timestamp ?? null,
      mediaType: m.media_type ?? null,
    }));
  } catch {
    // Account info is enough to decide; the post list is a nice-to-have.
  }
  return { ...base, posts };
}
