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
