import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { SORTIMENT } from "../../lib/catalog/sortiment";
import { buildPrintJobPayload, generatePrintPdf } from "../../lib/print-job";
import { getGarmentProfile } from "../../lib/print-spec";
import type { DesignRecord } from "../../lib/db";
import type { Order } from "../../lib/types";

// Druckvorgabe je Sortiment-Artikel (29.11.2026): Für jede SKU muss aus einem gespeicherten
// Design ein vollständiger Druckauftrag (Snapshot + PDF) entstehen – vor der Freischaltung,
// damit der Testdruck nur noch die Kalibrierung prüft, nicht die Pipeline.

// 64×64-PNG (rot) als Motiv; reicht für Snapshot, Platzierung und PDF-Einbettung
const MOTIV =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAAGUExUReIAGv///8Hxkq8AAAABYktHRAH/Ai3eAAAAB3RJTUUH6gsdASUNOSjqegAAAA9JREFUKM9jYBgFo4B8AAACQAABjMWrdwAAAABJRU5ErkJggg==";

function design(sku: string): DesignRecord {
  return {
    id: `test-${sku}`,
    frontImage: MOTIV,
    backImage: MOTIV,
    frontPreview: null,
    backPreview: null,
    productId: sku === "001" ? "1" : sku === "015" ? "2" : sku,
    frontTransform: { scale: 0.8, x: 5, y: -5 },
    backTransform: null,
    meta: null,
    frozenAt: null,
    zonesData: null,
  };
}

function order(sku: string, productId: string): Order {
  return {
    id: `OMHB-TEST-${sku}`,
    amountTotal: SORTIMENT[sku].vk,
    currency: "eur",
    status: "paid",
    items: [
      {
        productId,
        designId: `test-${sku}`,
        name: `Test ${sku}`,
        size: SORTIMENT[sku].groessen[0] ?? "Einheitsgröße",
        color: "Schwarz",
        quantity: 1,
        price: SORTIMENT[sku].vk,
      },
    ],
    locale: "de",
    shippingCountry: "DE",
  } as Order;
}

test("every sortiment SKU yields a print job and a print PDF @smoke", async () => {
  test.setTimeout(120_000);
  const fehler: string[] = [];
  for (const sku of Object.keys(SORTIMENT)) {
    try {
      const d = design(sku);
      const job = buildPrintJobPayload(`OMHB-TEST-${sku}`, [d]);
      const entry = job.designs[0];
      if (!entry.placement.front)
        fehler.push(`${sku}: keine Platzierung vorne`);
      if (job.printSpec.blank !== getGarmentProfile(d.productId!).blank)
        fehler.push(
          `${sku}: Rohling im Auftrag falsch (${job.printSpec.blank})`,
        );
      const bytes = await generatePrintPdf(order(sku, d.productId!), [d], job);
      const pdf = await PDFDocument.load(bytes);
      if (pdf.getPageCount() < 2)
        fehler.push(`${sku}: PDF hat nur ${pdf.getPageCount()} Seite(n)`);
    } catch (e) {
      fehler.push(`${sku}: ${(e as Error).message}`);
    }
  }
  expect(fehler).toEqual([]);
});
