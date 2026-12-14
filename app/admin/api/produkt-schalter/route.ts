import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { istBekannteSku } from "@/lib/produkt-schalter-regeln";
import { leseSchalterListe, setzeSchalter } from "@/lib/produkt-schalter";

// Produkt-Schalter (Admin). Geschützt durch proxy.ts (Matcher "/admin/:path*", Basic-Auth)
// und zusätzlich hier geprüft (fail-closed: ohne ADMIN_PASSWORD immer 401).
export const dynamic = "force-dynamic";

const KEIN_CACHE = { "Cache-Control": "private, no-store" };

function unauthorized() {
  return new NextResponse("Unauthorized", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ON ME HONEY B Admin"' },
  });
}

/** Schutz gegen fremde Seiten: Origin (falls gesendet) muss zum eigenen Host passen. */
function gleicherUrsprung(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return unauthorized();
  const liste = await leseSchalterListe();
  if (!liste.ok) {
    return NextResponse.json(
      { ok: false, error: liste.fehler },
      { status: 503, headers: KEIN_CACHE },
    );
  }
  return NextResponse.json(
    { ok: true, schalter: liste.zeilen },
    { headers: KEIN_CACHE },
  );
}

export async function PATCH(request: Request) {
  if (!isAdminRequest(request)) return unauthorized();
  if (!gleicherUrsprung(request)) {
    return NextResponse.json(
      { ok: false, error: "Fremder Ursprung" },
      { status: 403, headers: KEIN_CACHE },
    );
  }
  if (
    !(request.headers.get("content-type") ?? "").startsWith("application/json")
  ) {
    return NextResponse.json(
      { ok: false, error: "Content-Type application/json erwartet" },
      { status: 415, headers: KEIN_CACHE },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Ungültiges JSON" },
      { status: 400, headers: KEIN_CACHE },
    );
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: "Objekt {sku, aktiv} erwartet" },
      { status: 400, headers: KEIN_CACHE },
    );
  }
  const { sku, aktiv, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) {
    return NextResponse.json(
      { ok: false, error: "Nur die Felder sku und aktiv sind erlaubt" },
      { status: 400, headers: KEIN_CACHE },
    );
  }
  if (!istBekannteSku(sku)) {
    return NextResponse.json(
      { ok: false, error: 'Unbekannte SKU (erwartet z. B. "003")' },
      { status: 400, headers: KEIN_CACHE },
    );
  }
  if (typeof aktiv !== "boolean") {
    return NextResponse.json(
      { ok: false, error: "aktiv muss true oder false sein" },
      { status: 400, headers: KEIN_CACHE },
    );
  }

  try {
    const gespeichert = await setzeSchalter(sku, aktiv);
    return NextResponse.json(
      { ok: true, schalter: gespeichert },
      { headers: KEIN_CACHE },
    );
  } catch (err) {
    console.error(
      "[admin produkt-schalter] Speichern fehlgeschlagen:",
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json(
      {
        ok: false,
        error:
          "Schalter nicht gespeichert (Datenbank nicht erreichbar oder Migration 005 fehlt).",
      },
      { status: 503, headers: KEIN_CACHE },
    );
  }
}
