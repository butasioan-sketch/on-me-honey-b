import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { test, expect } from "@playwright/test";
import {
  releaseReport,
  checkReleaseGate,
  uncoveredGaps,
  PRODUCTION_EVIDENCE,
} from "../../lib/catalog/release-gate";
import { catalogFrontSrc } from "../../lib/catalog/families";
import { PRODUCTS_133 } from "../../lib/products-all-133";
import { SORTIMENT } from "../../lib/catalog/sortiment";
import {
  getAllProducts,
  getProductIncludingInactive,
} from "../../lib/products";
import { PRODUCT_FLAT } from "../../lib/pricing";
import { GARMENT_PROFILES } from "../../lib/print-spec";
import { SOFORT_VERFUEGBAR } from "../../lib/catalog/freigaben";

test.describe("Freigabe-Gate shop_live", () => {
  test("no SKU is flagged shop_live without a green gate @smoke", () => {
    const report = releaseReport();
    expect(report).toHaveLength(PRODUCTS_133.length);
    const violations = report
      .filter((r) => r.flaggedLive && uncoveredGaps(r).length > 0)
      .map((r) => `${r.sku}: ${uncoveredGaps(r).join(", ")}`);
    expect(violations).toEqual([]);

    mkdirSync("test-results", { recursive: true });
    writeFileSync(
      "test-results/release-gate.json",
      JSON.stringify(
        report.map((r) => ({
          sku: r.sku,
          ok: r.ok,
          flaggedLive: r.flaggedLive,
          missing: r.checks.filter((c) => !c.ok).map((c) => c.id),
        })),
        null,
        2,
      ),
    );
  });

  test("001 and 015 pass, 051 and 11-in-1 stay closed @smoke", () => {
    for (const sku of ["001", "015"]) {
      const r = checkReleaseGate(sku);
      // live mit dokumentierter Ausnahme: nur der Testdruck ist offen
      expect(uncoveredGaps(r), sku).toEqual([]);
      expect(
        r.checks.filter((c) => !c.ok).map((c) => c.id),
        sku,
      ).toEqual(["physicalTestPrint"]);
    }
    // Sortiment 29.11.2026: Rohling gesourct, aber ohne Testdruck + Freigabe nicht kaufbar
    const pillow = checkReleaseGate("051");
    expect(pillow.ok).toBe(false);
    expect(pillow.checks.find((c) => c.id === "blank")?.ok).toBe(true);
    expect(pillow.checks.find((c) => c.id === "physicalTestPrint")?.ok).toBe(
      false,
    );
    expect(pillow.checks.find((c) => c.id === "jonnyOk")?.ok).toBe(false);
    expect(
      checkReleaseGate("120").checks.find((c) => c.id === "notBlocked")?.ok,
    ).toBe(false);
  });

  test("every production evidence asset exists on disk @smoke", () => {
    const missing = Object.entries(PRODUCTION_EVIDENCE)
      .filter(([, e]) => !existsSync(`public${e.asset}`))
      .map(([sku, e]) => `${sku}: ${e.asset}`);
    expect(missing).toEqual([]);
  });

  test("photo flag matches a real file for every SKU @smoke", () => {
    const missing = releaseReport()
      .filter((r) => r.checks.find((c) => c.id === "photo")?.ok)
      .filter((r) => !existsSync(`public${catalogFrontSrc(r.sku)}`))
      .map((r) => r.sku);
    expect(missing).toEqual([]);
  });
});

test.describe("Sortiment verkaufsbereit (29.11.2026)", () => {
  test("purchasable set follows SOFORT_VERFUEGBAR @smoke", () => {
    const kaufbar = getAllProducts().map((p) => p.id);
    if (SOFORT_VERFUEGBAR.an) {
      // Jonny 18.12.2026: alles sofort verfügbar – jede Sortiment-SKU außer 001/015 (laufen als 1/2)
      const erwartet = Object.keys(SORTIMENT).filter(
        (k) => k !== "001" && k !== "015",
      );
      expect(kaufbar.slice(0, 2)).toEqual(["1", "2"]);
      expect(kaufbar.slice(2).sort()).toEqual(erwartet.sort());
      // jedes kaufbare Produkt hat einen Serverpreis
      for (const id of kaufbar) expect(PRODUCT_FLAT[id], id).toBeGreaterThan(0);
    } else {
      // Einzelfreigabe: nur die Live-Produkte, jede weitere braucht ein grünes Gate
      expect(kaufbar).toEqual(["1", "2"]);
    }
  });

  test("every sortiment SKU has price, profile and catalog entry @smoke", () => {
    const fehler: string[] = [];
    for (const e of Object.values(SORTIMENT)) {
      const reg = PRODUCTS_133.find((p) => p.sku === e.sku);
      if (!reg) fehler.push(`${e.sku}: fehlt im Katalog`);
      if (!(e.vk > 0)) fehler.push(`${e.sku}: kein VK`);
      if (e.farben.length === 0) fehler.push(`${e.sku}: keine Farbe`);
      if (e.sku === "001" || e.sku === "015") continue;
      const p = getProductIncludingInactive(e.sku);
      if (!p) fehler.push(`${e.sku}: kein Laufzeitprodukt`);
      else if (
        p.price !== e.vk ||
        PRODUCT_FLAT[e.sku] !== e.vk ||
        reg?.price !== e.vk
      )
        fehler.push(`${e.sku}: Preis abweichend`);
      if (!GARMENT_PROFILES[e.sku]) fehler.push(`${e.sku}: kein Druckprofil`);
      else if (GARMENT_PROFILES[e.sku].overlayVerified)
        fehler.push(`${e.sku}: Profil ohne Testdruck verifiziert`);
    }
    expect(fehler).toEqual([]);
  });
});
