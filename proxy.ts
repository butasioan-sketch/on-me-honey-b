import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hasValidInternalKey, isAdminRequest } from "@/lib/admin-auth";
import { checkRateLimit, clientIp, peekRateLimit } from "@/lib/rate-limit";

const isProduction =
  process.env.NODE_ENV === "production" || process.env.VERCEL;

// Fehlversuche (falsches Passwort / falscher Internal-Key) je IP begrenzen.
const LOGIN_FAIL_LIMIT = 10;
const LOGIN_FAIL_WINDOW_MS = 10 * 60_000;

function loginKey(request: NextRequest): string {
  return `admin-login:${clientIp(request)}`;
}

function tooManyAttempts(retryAfter: number): NextResponse {
  return new NextResponse("Zu viele fehlgeschlagene Anmeldungen", {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}

/** Gesperrte IP? Wird VOR der Passwortprüfung geprüft, damit auch ein
 *  richtiges Passwort während der Sperre nichts verrät. */
function lockedOut(request: NextRequest): NextResponse | null {
  const r = peekRateLimit(loginKey(request), LOGIN_FAIL_LIMIT);
  return r.ok ? null : tooManyAttempts(r.retryAfter);
}

/** Fehlversuch zählen — nur wenn überhaupt Zugangsdaten mitgeschickt wurden
 *  (der erste Browser-Aufruf ohne Header ist kein Fehlversuch). */
function recordFailure(request: NextRequest): void {
  if (
    request.headers.get("authorization") ||
    request.headers.get("x-internal-key")
  ) {
    checkRateLimit(loginKey(request), LOGIN_FAIL_LIMIT, LOGIN_FAIL_WINDOW_MS);
  }
}

/** Basic-Auth wie /admin: fail-closed in Production ohne ADMIN_PASSWORD,
 *  zeitkonstanter Vergleich über isAdminRequest(), Rate-Limit für Fehlversuche. */
function requireAdmin(request: NextRequest): NextResponse {
  if (!process.env.ADMIN_PASSWORD) {
    if (isProduction) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    return NextResponse.next(); // Dev: allow
  }
  const locked = lockedOut(request);
  if (locked) return locked;
  if (isAdminRequest(request)) return NextResponse.next();
  recordFailure(request);
  return new NextResponse("Admin Login erforderlich", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ON ME HONEY B Admin"' },
  });
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/api/orders") {
    // POST: nur mit Internal-Key (Stripe-Webhook) — Env fehlt => Production fail-closed
    if (request.method === "POST") {
      if (!process.env.INTERNAL_API_KEY) {
        if (isProduction) {
          return new NextResponse("Unauthorized", { status: 401 });
        }
        return NextResponse.next(); // Dev: allow
      }
      const locked = lockedOut(request);
      if (locked) return locked;
      if (hasValidInternalKey(request)) return NextResponse.next();
      recordFailure(request);
      return new NextResponse("Unauthorized", { status: 401 });
    }
    // GET mit ?id= : oeffentlich (Tracking, Route liefert reduzierte Daten)
    if (request.method === "GET" && request.nextUrl.searchParams.get("id")) {
      return NextResponse.next();
    }
    // GET-Liste/Stats + PATCH: nur Admin (Basic-Auth wie /admin)
    return requireAdmin(request);
  }

  if (pathname.endsWith("/print-pdf")) {
    // Druckauftrag-PDF enthält Kundenmotive — gleiches Schutzmodell wie /admin
    return requireAdmin(request);
  }

  if (pathname === "/api/reviews") {
    if (request.method === "POST") return NextResponse.next();

    if (request.method === "GET") {
      const status = request.nextUrl.searchParams.get("status") || "approved";
      if (request.nextUrl.searchParams.get("stats") === "true")
        return NextResponse.next();
      if (status === "approved" || !request.nextUrl.searchParams.get("status"))
        return NextResponse.next();
    }

    return requireAdmin(request);
  }

  // /api/email, /api/newsletter/admin, /api/analytics - nur mit Internal-Key oder Admin
  // Seitenaufrufe (nur nach Cookie-Einwilligung im Client) dürfen ohne Login gemeldet werden;
  // die Route begrenzt Rate und Felder. Lesen bleibt Admin-only.
  if (pathname === "/api/analytics" && request.method === "POST") {
    return NextResponse.next();
  }
  if (
    pathname === "/api/email" ||
    pathname === "/api/newsletter/admin" ||
    pathname === "/api/analytics"
  ) {
    // Gesperrte IP auch für Internal-Key-Raten sperren
    const locked = lockedOut(request);
    if (locked) return locked;
    // Erst Internal-Key prüfen (für automatisierte Systeme), zeitkonstant
    if (hasValidInternalKey(request)) {
      return NextResponse.next();
    }
    // Fallback auf Admin-Auth
    return requireAdmin(request);
  }

  if (pathname.startsWith("/admin")) {
    return requireAdmin(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/orders",
    "/api/orders/:id/print-pdf",
    "/api/reviews",
    "/api/email",
    "/api/newsletter/admin",
    "/api/analytics",
  ],
};
