import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import {
  bestellungFaellig,
  designIdsAusBestellung,
  ohneBilddaten,
  waehleLoeschungen,
  type BestellZeile,
  type EntwurfZeile,
} from "../../lib/loeschfristen";
import { buildPrintJobPayload, generatePrintPdf } from "../../lib/print-job";
import type { DesignRecord } from "../../lib/db";
import type { Order } from "../../lib/types";

// Löschfristen (Inhaber-Entscheidung 16.12.2026) – reine Auswahl-Logik, kein Browser, keine DB.

const JETZT = new Date("2026-12-16T12:00:00Z");
const vor = (tage: number, stunden = 0) =>
  new Date(
    JETZT.getTime() - tage * 86_400_000 - stunden * 3_600_000,
  ).toISOString();

const entwurf = (
  id: string,
  alterTage: number,
  extra: Partial<EntwurfZeile> = {},
): EntwurfZeile => ({
  id,
  createdAt: vor(alterTage),
  frozenAt: null,
  hatBilddaten: true,
  ...extra,
});

const bestellung = (
  id: string,
  extra: Partial<BestellZeile> = {},
): BestellZeile => ({
  id,
  status: "shipped",
  createdAt: vor(90),
  shippedAt: vor(31),
  designIds: [],
  printJobHatBilder: false,
  ...extra,
});

test.describe("Löschfristen @smoke", () => {
  test("unbezahlte Entwürfe: erst ab 7 Tagen, nie eingefroren oder bestellt", () => {
    const designs = [
      entwurf("neu", 6, {}),
      entwurf("grenze-knapp", 6.99),
      entwurf("alt", 7),
      entwurf("sehr-alt", 40),
      entwurf("eingefroren-ohne-bestellung", 40, { frozenAt: vor(39) }),
      entwurf("bestellt-in-arbeit", 40),
      entwurf("ohne-datum", 0, { createdAt: null }),
    ];
    const orders = [
      bestellung("O1", {
        status: "paid",
        shippedAt: null,
        designIds: ["bestellt-in-arbeit"],
      }),
    ];
    const { entwuerfe, motive } = waehleLoeschungen(designs, orders, JETZT);
    expect(entwuerfe.sort()).toEqual(["alt", "sehr-alt"]);
    expect(motive).toEqual([]);
  });

  test("bezahlte Motive: 30 Tage nach Versand, sonst Rückfall 60 Tage nach Zahlung", () => {
    const designs = [
      entwurf("d-versand-31", 90),
      entwurf("d-versand-29", 90),
      entwurf("d-zugestellt-30", 90),
      entwurf("d-legacy-61", 90),
      entwurf("d-legacy-59", 90),
      entwurf("d-produktion", 90),
      entwurf("d-bezahlt", 120),
      entwurf("d-storniert", 120),
      entwurf("d-schon-leer", 120, { hatBilddaten: false, frozenAt: vor(119) }),
    ];
    const orders = [
      bestellung("A", { designIds: ["d-versand-31"] }),
      bestellung("B", { shippedAt: vor(29), designIds: ["d-versand-29"] }),
      bestellung("C", {
        status: "delivered",
        shippedAt: vor(30),
        designIds: ["d-zugestellt-30"],
      }),
      bestellung("D", {
        shippedAt: null,
        createdAt: vor(61),
        designIds: ["d-legacy-61"],
      }),
      bestellung("E", {
        shippedAt: null,
        createdAt: vor(59),
        designIds: ["d-legacy-59"],
      }),
      bestellung("F", {
        status: "production",
        shippedAt: null,
        createdAt: vor(100),
        designIds: ["d-produktion"],
      }),
      bestellung("G", {
        status: "paid",
        shippedAt: null,
        createdAt: vor(120),
        designIds: ["d-bezahlt"],
      }),
      bestellung("H", {
        status: "cancelled",
        shippedAt: null,
        createdAt: vor(120),
        designIds: ["d-storniert"],
      }),
      bestellung("I", { designIds: ["d-schon-leer"] }),
    ];
    const { entwuerfe, motive } = waehleLoeschungen(designs, orders, JETZT);
    expect(entwuerfe).toEqual([]);
    expect(motive.sort()).toEqual([
      "d-legacy-61",
      "d-storniert",
      "d-versand-31",
      "d-zugestellt-30",
    ]);
  });

  test("Stornierung: 30 Tage nach cancelled_at, sonst 60 Tage nach Anlage", () => {
    const st = (extra: Partial<BestellZeile>) =>
      bestellung("S", { status: "cancelled", shippedAt: null, ...extra });
    expect(
      bestellungFaellig(
        st({ cancelledAt: vor(29), createdAt: vor(200) }),
        JETZT,
      ),
    ).toBe(false);
    expect(bestellungFaellig(st({ cancelledAt: vor(30, 1) }), JETZT)).toBe(
      true,
    );
    expect(
      bestellungFaellig(st({ cancelledAt: null, createdAt: vor(59) }), JETZT),
    ).toBe(false);
    expect(
      bestellungFaellig(st({ cancelledAt: null, createdAt: vor(61) }), JETZT),
    ).toBe(true);
  });

  test("on_hold wird nie angefasst – auch nicht, wenn das Design an mehreren Bestellungen hängt", () => {
    const designs = [entwurf("geteilt", 200), entwurf("halt", 200)];
    const orders = [
      bestellung("X1", { designIds: ["geteilt"], printJobHatBilder: true }),
      bestellung("X2", {
        status: "on_hold",
        shippedAt: vor(100),
        designIds: ["geteilt"],
      }),
      bestellung("X3", {
        status: "on_hold",
        shippedAt: vor(100),
        designIds: ["halt"],
        printJobHatBilder: true,
      }),
    ];
    expect(bestellungFaellig(orders[1], JETZT)).toBe(false);
    const { entwuerfe, motive, printJobs } = waehleLoeschungen(
      designs,
      orders,
      JETZT,
    );
    expect(entwuerfe).toEqual([]);
    expect(motive).toEqual([]);
    // X1 ist fällig – sein Snapshot wird bereinigt, das geteilte Motiv bleibt wegen X2
    expect(printJobs).toEqual(["X1"]);
  });

  test("idempotent: zweiter Lauf nach dem Leeren wählt nichts mehr", () => {
    const orders = [bestellung("A", { designIds: ["d1"] })];
    const erster = waehleLoeschungen([entwurf("d1", 90)], orders, JETZT);
    expect(erster.motive).toEqual(["d1"]);
    const zweiter = waehleLoeschungen(
      [entwurf("d1", 90, { hatBilddaten: false })],
      orders.map((o) => ({ ...o, printJobHatBilder: false })),
      JETZT,
    );
    expect(zweiter).toEqual({ entwuerfe: [], motive: [], printJobs: [] });
  });

  test("Design-IDs aus design_id und items (JSON oder Text)", () => {
    expect(
      designIdsAusBestellung("D0", [
        { designId: "D1" },
        { designId: "D0" },
        {},
      ]).sort(),
    ).toEqual(["D0", "D1"]);
    expect(
      designIdsAusBestellung(null, JSON.stringify([{ designId: "D2" }])),
    ).toEqual(["D2"]);
    expect(designIdsAusBestellung(null, "kaputt")).toEqual([]);
  });

  test("Snapshot: nur Bilddaten werden entfernt, Platzierung bleibt", () => {
    const job = {
      orderId: "O",
      designs: [
        {
          id: "d",
          hasFront: true,
          frontTransform: { scale: 1, x: 2, y: 3 },
          bild: "data:image/png;base64,AAAA",
        },
      ],
    };
    expect(ohneBilddaten(job)).toEqual({
      orderId: "O",
      designs: [
        {
          id: "d",
          hasFront: true,
          frontTransform: { scale: 1, x: 2, y: 3 },
          bild: null,
        },
      ],
    });
  });

  test("Druck-PDF mit gelöschten Bilddaten: kein Fehler, Platzierung bleibt", async () => {
    const d: DesignRecord = {
      id: "DSGN-GELOESCHT",
      frontImage: null,
      backImage: null,
      frontPreview: null,
      backPreview: null,
      productId: "1",
      frontTransform: { scale: 0.8, x: 5, y: -5 },
      backTransform: null,
      meta: null,
      frozenAt: vor(80),
      zonesData: null,
      bilderGeloeschtAm: vor(1),
    };
    // Snapshot aus der Zahlungszeit: Vorderseite hatte ein Motiv
    const job = buildPrintJobPayload("OMHB-LOESCH", [
      { ...d, frontImage: "data:image/png;base64,AAAA" },
    ]);
    const order = {
      id: "OMHB-LOESCH",
      amountTotal: 4499,
      currency: "eur",
      status: "shipped",
      items: [
        {
          productId: "1",
          designId: d.id,
          name: "AirFit Pro",
          size: "M",
          color: "Weiß",
          quantity: 1,
          price: 4499,
        },
      ],
      locale: "de",
      shippingCountry: "DE",
    } as Order;
    const bytes = await generatePrintPdf(order, [d], job);
    const pdf = await PDFDocument.load(bytes);
    // Auftragskopf + Druckblatt (Hinweis) + Platzierung + Kundenblick (Hinweis)
    expect(pdf.getPageCount()).toBe(4);
  });
});
