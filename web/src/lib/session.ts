/**
 * Single-user session: a signed JWT (HS256, SESSION_SECRET) in an httpOnly cookie.
 * Verified optimistically in src/proxy.ts and again in every Server Action.
 */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "mr_session";
const MAX_AGE_S = 30 * 24 * 60 * 60;

function key(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be >= 32 chars");
  return new TextEncoder().encode(secret);
}

export async function signSession(): Promise<{ token: string; maxAge: number }> {
  const token = await new SignJWT({ sub: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(key());
  return { token, maxAge: MAX_AGE_S };
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.sub === "owner";
  } catch {
    return false;
  }
}
