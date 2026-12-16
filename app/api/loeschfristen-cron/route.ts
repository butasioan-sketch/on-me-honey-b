import { NextRequest, NextResponse } from "next/server";
import { fuehreLoeschfristenAus, istSpalteFehlt } from "@/lib/loeschfristen-db";

// Täglicher Löschlauf für Kundenmotive (vercel.json → crons). Regeln: lib/loeschfristen.ts.
// Geschützt wie /api/health-cron: nur mit "Authorization: Bearer $CRON_SECRET" (Vercel Cron
// setzt den Header selbst). ?probelauf=1 zählt nur, ohne etwas zu löschen.
// Protokolliert ausschließlich Anzahlen – keine IDs, keine personenbezogenen Daten.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (
    !cronSecret ||
    request.headers.get("authorization") !== `Bearer ${cronSecret}`
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const probelauf = new URL(request.url).searchParams.get("probelauf") === "1";
  const start = Date.now();
  try {
    const ergebnis = await fuehreLoeschfristenAus(probelauf);
    const bericht = { ok: true, ...ergebnis, ms: Date.now() - start };
    console.log(
      `[loeschfristen] ${probelauf ? "Probelauf" : "Lauf"}: Entwürfe ${ergebnis.entwuerfeGeloescht}, Motive ${ergebnis.motiveEntfernt}, Snapshots ${ergebnis.printJobsBereinigt}`,
    );
    return NextResponse.json(bericht, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const grund = istSpalteFehlt(err)
      ? "Migration 006 fehlt (scripts/migrations/006-loeschfristen.sql)"
      : err instanceof Error
        ? err.name
        : "Unbekannter Fehler";
    console.error("[loeschfristen] Lauf abgebrochen:", grund);
    return NextResponse.json(
      { ok: false, error: grund },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
