import { authConfig, isAllowedOrigin } from "@/lib/auth/config";
import { readSession, readUnlock } from "@/lib/auth/local-session";
import { setUnlockCookie } from "@/lib/auth/cookies";
import { isDemoMode } from "@/lib/demo/mode";
import { buildContentSecurityPolicy, createNonce, firebaseAuthOrigin, NONCE_HEADER } from "@/lib/security/content-security-policy";
import { NextRequest, NextResponse } from "next/server";

const privateHeaders = { "Cache-Control": "private, no-store" };
function deny(status: number) { return NextResponse.json({ ok: false }, { status, headers: privateHeaders }); }
function destination(request: NextRequest, path: string, origin: string) {
  const url = new URL(path, origin);
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url, { headers: privateHeaders });
}
/** Moved here from next.config.ts, whose redirects skip the proxy and the security headers. */
const movedPages: Record<string, string> = { "/investments/emergency-reserve": "/reserve" };
/** Lets a request through. A page also gets its own nonce, which Next reads from the request policy while rendering. */
function proceed(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (movedPages[path]) {
    const url = request.nextUrl.clone();
    url.pathname = movedPages[path];
    return NextResponse.redirect(url, { status: 308, headers: privateHeaders });
  }
  if (path.startsWith("/api/")) return NextResponse.next({ headers: privateHeaders });
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy({ nonce, authOrigin: isDemoMode() ? null : firebaseAuthOrigin(), development: process.env.NODE_ENV === "development" });
  const headers = new Headers(request.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set("Content-Security-Policy", policy);
  return NextResponse.next({ request: { headers }, headers: { ...privateHeaders, "Content-Security-Policy": policy } });
}
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (isDemoMode()) {
    if (path === "/api/pin" || path === "/api/unlock" || path.startsWith("/api/security") || path === "/api/session" || path.startsWith("/api/session/")) return deny(404);
    return proceed(request);
  }
  if (process.env.NODE_ENV === "development" && path === "/_next/webpack-hmr" && request.method === "GET") return NextResponse.next();
  // Public illustrations (no user data) must load on the login and lock screens.
  if ((path.startsWith("/_next/static/") || path.startsWith("/images/") || path === "/favicon.ico" || path === "/icon.png") &&["GET", "HEAD"].includes(request.method)) return NextResponse.next();
  let origin: string;
  try { origin = authConfig().origin; } catch {
    return path === "/login" && ["GET", "HEAD"].includes(request.method) ? proceed(request) : deny(503);
  }
  const incoming = new URL(request.url);
  if (request.headers.get("host")) incoming.host = request.headers.get("host")!;
  // MCP has its own bearer authentication and loopback host/origin validation.
  if (path === "/api/mcp") return proceed(request);
  if (!isAllowedOrigin(incoming.origin, origin)) {
    if (["GET", "HEAD"].includes(request.method) && !path.startsWith("/api/")) return NextResponse.redirect(new URL(path + request.nextUrl.search, origin), { headers: privateHeaders });
    return deny(403);
  }
  if ((path === "/login" && ["GET", "HEAD"].includes(request.method)) || (path === "/api/session" && ["POST", "DELETE"].includes(request.method))) return proceed(request);
  const session = readSession(request.cookies.get("session")?.value);
  if (!session) return path.startsWith("/api/") ? deny(401) : destination(request, "/login", incoming.origin);
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !isAllowedOrigin(request.headers.get("origin"), origin)) return deny(403);
  if (["/lock", "/api/pin", "/api/unlock"].includes(path)) return proceed(request);
  const unlock = readUnlock(request.cookies.get("unlock")?.value, session);
  if (!unlock) return path.startsWith("/api/") ? deny(423) : destination(request, "/lock", incoming.origin);
  const response = proceed(request);
  if (Date.now() - unlock.lastActivity >= 60000) setUnlockCookie(response, { ...unlock, lastActivity: Date.now() });
  return response;
}
export const config = { matcher: "/:path*" };
