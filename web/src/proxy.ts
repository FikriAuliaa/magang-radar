import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Public paths; everything else requires a valid session cookie. */
const PUBLIC = [/^\/login$/, /^\/demo(\/.*)?$/];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((re) => re.test(pathname))) return NextResponse.next();

  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Skip Next internals and public static files (PWA assets arrive in phase 5).
  matcher: ["/((?!_next/|favicon.ico|manifest.webmanifest|sw.js|icons/|robots.txt).*)"],
};
