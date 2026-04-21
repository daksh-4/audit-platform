import { NextResponse, type NextRequest } from "next/server";
import { decryptSession } from "@/lib/session";

const RESPOND_POST_LIMIT = 10;
const RESPOND_WINDOW_MS = 60_000;

const ipHits = new Map<string, { count: number; resetAt: number }>();

function clientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt < now) {
    ipHits.set(ip, { count: 1, resetAt: now + RESPOND_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  if (entry.count > RESPOND_POST_LIMIT) return true;
  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    request.method === "POST" &&
    /^\/audit\/[^/]+\/respond\/?$/.test(pathname)
  ) {
    if (rateLimited(clientIp(request))) {
      return NextResponse.json(
        { error: "Too many submissions. Try again in a minute." },
        { status: 429 }
      );
    }
  }

  const needsAuth =
    pathname === "/builder" ||
    pathname.startsWith("/builder/") ||
    pathname.startsWith("/api/audits");

  if (!needsAuth) return NextResponse.next();

  const token = request.cookies.get("session")?.value;
  const session = await decryptSession(token);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("reason", token ? "expired" : "required");
    loginUrl.searchParams.set("returnTo", pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/builder/:path*",
    "/builder",
    "/api/audits/:path*",
    "/audit/:path*",
  ],
};
