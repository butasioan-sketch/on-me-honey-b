// Datenbank-Teil der Löschfristen (Auswahl-Logik: lib/loeschfristen.ts).
// Liest nur IDs, Zeitpunkte, Status und Ja/Nein-Kennzeichen – nie Bilddaten oder Kundendaten.
// Jede Änderung prüft die Bedingungen in SQL erneut (Schutz gegen Zahlung/Statuswechsel
// zwischen Auswahl und Ausführung). Mehrfach ausführen ist folgenlos (idempotent).

import { getPg } from "./db";
import {
  ABGESCHLOSSEN_STATUS,
  ENTWURF_FRIST_TAGE,
  designIdsAusBestellung,
  ohneBilddaten,
  waehleLoeschungen,
  type BestellZeile,
  type EntwurfZeile,
} from "./loeschfristen";

type Sql = {
  query: (q: string, p?: unknown[]) => Promise<Record<string, unknown>[]>;
};

export interface LoeschErgebnis {
  probelauf: boolean;
  entwuerfeGeloescht: number;
  motiveEntfernt: number;
  printJobsBereinigt: number;
}

/** Fehlt eine Spalte aus Migration 006? (Postgres 42703 = undefined_column) */
export function istSpalteFehlt(err: unknown): boolean {
  return (
    !!err &&
    typeof err === "object" &&
    (err as { code?: unknown }).code === "42703"
  );
}

// Bestellung verweist auf das Design (design_id oder items[].designId)
const VERWEIST = `(o.design_id = designs.id OR o.items @> jsonb_build_array(jsonb_build_object('designId', designs.id)))`;
const HAT_BILDDATEN = `(front_image IS NOT NULL OR back_image IS NOT NULL OR front_preview IS NOT NULL OR back_preview IS NOT NULL OR zones_data IS NOT NULL OR meta IS NOT NULL)`;

export async function fuehreLoeschfristenAus(
  probelauf = false,
  jetzt: Date = new Date(),
): Promise<LoeschErgebnis> {
  const sql = (await getPg()) as Sql | null;
  if (!sql) throw new Error("Keine Datenbank konfiguriert");

  // Kandidaten: älter als die Entwurfsfrist (bezahlte Motive sind nach 30 Tagen Versand ohnehin älter)
  const designRows = await sql.query(
    `SELECT id, created_at, frozen_at, ${HAT_BILDDATEN} AS hat_bilddaten
       FROM designs
      WHERE created_at < NOW() - ($1::int * INTERVAL '1 day')
        AND (frozen_at IS NULL OR ${HAT_BILDDATEN})`,
    [ENTWURF_FRIST_TAGE],
  );
  const orderRows = await sql.query(
    `SELECT id, status, created_at, shipped_at, cancelled_at, design_id, items,
            (print_job IS NOT NULL AND print_job::text LIKE '%data:image%') AS print_job_hat_bilder
       FROM orders`,
  );

  const designs: EntwurfZeile[] = designRows.map((r) => ({
    id: String(r.id),
    createdAt: r.created_at as string | Date | null,
    frozenAt: r.frozen_at as string | Date | null,
    hatBilddaten: r.hat_bilddaten === true,
  }));
  const bestellungen: BestellZeile[] = orderRows.map((r) => ({
    id: String(r.id),
    status: String(r.status ?? ""),
    createdAt: r.created_at as string | Date | null,
    shippedAt: r.shipped_at as string | Date | null,
    cancelledAt: r.cancelled_at as string | Date | null,
    designIds: designIdsAusBestellung(r.design_id, r.items),
    printJobHatBilder: r.print_job_hat_bilder === true,
  }));

  const auswahl = waehleLoeschungen(designs, bestellungen, jetzt);
  if (probelauf) {
    return {
      probelauf: true,
      entwuerfeGeloescht: auswahl.entwuerfe.length,
      motiveEntfernt: auswahl.motive.length,
      printJobsBereinigt: auswahl.printJobs.length,
    };
  }

  let entwuerfeGeloescht = 0;
  if (auswahl.entwuerfe.length) {
    const rows = await sql.query(
      `DELETE FROM designs
        WHERE id = ANY($1::text[])
          AND frozen_at IS NULL
          AND created_at < NOW() - ($2::int * INTERVAL '1 day')
          AND NOT EXISTS (SELECT 1 FROM orders o WHERE ${VERWEIST})
        RETURNING id`,
      [auswahl.entwuerfe, ENTWURF_FRIST_TAGE],
    );
    entwuerfeGeloescht = rows.length;
  }

  let motiveEntfernt = 0;
  if (auswahl.motive.length) {
    const rows = await sql.query(
      `UPDATE designs
          SET front_image = NULL, back_image = NULL,
              front_preview = NULL, back_preview = NULL,
              zones_data = NULL, meta = NULL,
              bilder_geloescht_am = COALESCE(bilder_geloescht_am, NOW())
        WHERE id = ANY($1::text[])
          AND ${HAT_BILDDATEN}
          AND NOT EXISTS (
            SELECT 1 FROM orders o
             WHERE ${VERWEIST} AND NOT (o.status = ANY($2::text[]))
          )
        RETURNING id`,
      [auswahl.motive, [...ABGESCHLOSSEN_STATUS]],
    );
    motiveEntfernt = rows.length;
  }

  let printJobsBereinigt = 0;
  for (const id of auswahl.printJobs) {
    const rows = await sql.query(
      `SELECT print_job FROM orders WHERE id = $1 AND status = ANY($2::text[])`,
      [id, [...ABGESCHLOSSEN_STATUS]],
    );
    if (!rows.length) continue;
    const roh = rows[0].print_job;
    const job = typeof roh === "string" ? JSON.parse(roh) : roh;
    const bereinigt = ohneBilddaten(job);
    if (JSON.stringify(bereinigt) === JSON.stringify(job)) continue;
    await sql.query(
      `UPDATE orders SET print_job = $2::jsonb WHERE id = $1 AND status = ANY($3::text[])`,
      [id, JSON.stringify(bereinigt), [...ABGESCHLOSSEN_STATUS]],
    );
    printJobsBereinigt++;
  }

  return {
    probelauf: false,
    entwuerfeGeloescht,
    motiveEntfernt,
    printJobsBereinigt,
  };
}
