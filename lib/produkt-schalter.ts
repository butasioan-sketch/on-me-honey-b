/**
 * Produkt-Schalter (Admin, 13.12.2026) – nur Server: Datenbank (Tabelle produkt_schalter,
 * scripts/migrations/005-produkt-schalter.sql) und Next-Cache. Regeln: lib/produkt-schalter-regeln.ts.
 * Nie aus Client-Komponenten importieren; der Client fragt GET /api/produkt-schalter.
 *
 * Keine Zeile = eingeschaltet. Ohne DB, ohne Tabelle oder bei DB-Fehler gilt alles als
 * eingeschaltet (leere Menge + console.warn) – Shopseiten stürzen nie wegen des Schalters ab.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { getPg } from "@/lib/db";
import { istBekannteSku, sicherLaden } from "@/lib/produkt-schalter-regeln";

/** Cache-Tag aller Daten und ISR-Seiten, die den Schalter lesen. */
export const SCHALTER_TAG = "produkt-schalter";

type Sql = {
  query: (q: string, p?: unknown[]) => Promise<Record<string, unknown>[]>;
};

async function sqlClient(): Promise<Sql | null> {
  return (await getPg()) as Sql | null;
}

function hatDatenbank(): boolean {
  return !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

// Gleiche Warnung nur einmal je Prozess (der Build rendert viele Seiten nacheinander)
const gewarnt = new Set<string>();
function warneEinmal(meldung: string): void {
  if (gewarnt.has(meldung)) return;
  gewarnt.add(meldung);
  console.warn(`[produkt-schalter] ${meldung}`);
}

async function ladeAusDb(): Promise<string[]> {
  const sql = await sqlClient();
  if (!sql) throw new Error("Keine Datenbank konfiguriert");
  const rows = await sql.query(
    "SELECT sku FROM produkt_schalter WHERE aktiv = false ORDER BY sku",
  );
  return rows.map((r) => String(r.sku));
}

// Fehler werfen statt leere Liste liefern: unstable_cache speichert dann nichts,
// der nächste Aufruf versucht es erneut (Rückfall auf "alles an" erst in sicherLaden).
const ausGecacht = unstable_cache(ladeAusDb, ["produkt-schalter-aus-v1"], {
  tags: [SCHALTER_TAG],
  revalidate: 60,
});

/** SKUs (001–133), die per Admin ausgeschaltet sind. Gecacht (Tag "produkt-schalter", 60 s). */
export async function ausgeschalteteSkus(): Promise<Set<string>> {
  if (!hatDatenbank()) {
    warneEinmal("Keine Datenbank konfiguriert – alle Produkte eingeschaltet.");
    return new Set();
  }
  return sicherLaden(ausGecacht, warneEinmal);
}

export interface SchalterZeile {
  sku: string;
  aktiv: boolean;
  geaendertAm: string;
}

export type SchalterListe =
  | { ok: true; zeilen: SchalterZeile[] }
  | { ok: false; fehler: string };

function zeile(r: Record<string, unknown>): SchalterZeile {
  return {
    sku: String(r.sku),
    aktiv: r.aktiv === true,
    geaendertAm: new Date(r.geaendert_am as string).toISOString(),
  };
}

/** Admin: alle gespeicherten Schalter ungecacht (frisch aus der DB). */
export async function leseSchalterListe(): Promise<SchalterListe> {
  const sql = await sqlClient();
  if (!sql) return { ok: false, fehler: "Keine Datenbank konfiguriert." };
  try {
    const rows = await sql.query(
      "SELECT sku, aktiv, geaendert_am FROM produkt_schalter ORDER BY sku",
    );
    return {
      ok: true,
      zeilen: rows.map(zeile).filter((z) => istBekannteSku(z.sku)),
    };
  } catch (err) {
    console.warn(
      "[produkt-schalter] Liste nicht lesbar:",
      err instanceof Error ? err.message : err,
    );
    return {
      ok: false,
      fehler:
        "Tabelle produkt_schalter nicht lesbar (Migration 005 angewendet?).",
    };
  }
}

/**
 * Admin: Schalter setzen (Upsert) und danach alle Seiten mit dem Tag sofort verfallen lassen.
 * Wirft bei unbekannter SKU oder ohne DB – Erfolg nur mit der von der DB bestätigten Zeile.
 */
export async function setzeSchalter(
  sku: string,
  aktiv: boolean,
): Promise<SchalterZeile> {
  if (!istBekannteSku(sku)) throw new Error(`Unbekannte SKU: ${sku}`);
  if (typeof aktiv !== "boolean") throw new Error("aktiv muss boolean sein");
  const sql = await sqlClient();
  if (!sql) throw new Error("Keine Datenbank konfiguriert");
  const rows = await sql.query(
    `INSERT INTO produkt_schalter (sku, aktiv, geaendert_am) VALUES ($1, $2, NOW())
     ON CONFLICT (sku) DO UPDATE SET aktiv = EXCLUDED.aktiv, geaendert_am = NOW()
     RETURNING sku, aktiv, geaendert_am`,
    [sku, aktiv],
  );
  if (rows.length !== 1) throw new Error("Schalter nicht gespeichert");
  // Sofort verfallen (nicht "max"): Admin erwartet, dass "aus" beim nächsten Aufruf greift.
  revalidateTag(SCHALTER_TAG, { expire: 0 });
  return zeile(rows[0]);
}
