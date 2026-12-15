import { expect, test } from "@playwright/test";
import { CATALOG } from "../../lib/catalog/families";
import {
  PRINT_METHODS,
  allowedPrintMethods,
  isSublimationOnlyFamily,
  printMethodForSku,
} from "../../lib/print-method";
import { getPrintMethod } from "../../lib/print-spec";
import { SORTIMENT } from "../../lib/catalog/sortiment";

// Reine Logik-Prüfung, kein Browser nötig.
test.describe("Druckverfahren Sublimation / DTF", () => {
  const records = Object.values(CATALOG);

  test("alle Katalog-SKUs bekommen ein erlaubtes Verfahren", () => {
    expect(records.length).toBeGreaterThan(100);
    for (const r of records) {
      const m = printMethodForSku(r.sku, String(r.familyId));
      expect(allowedPrintMethods(String(r.familyId)), `SKU ${r.sku}`).toContain(
        m,
      );
    }
  });

  test("Hartware und Tassen werden nie mit DTF gedruckt", () => {
    for (const r of records) {
      if (isSublimationOnlyFamily(String(r.familyId))) {
        expect(
          printMethodForSku(r.sku, String(r.familyId)),
          `SKU ${r.sku}`,
        ).toBe("sublimation");
      }
    }
  });

  test("verkaufte Produkte bleiben Sublimation", () => {
    for (const sku of ["001", "015", "051"]) {
      expect(printMethodForSku(sku, String(CATALOG[sku].familyId))).toBe(
        "sublimation",
      );
    }
    for (const id of ["1", "2", "3"]) {
      expect(getPrintMethod(id), `Shop-ID ${id}`).toBe("sublimation");
    }
  });

  test("Sortiment entscheidet, wenn es genau ein Verfahren nennt", () => {
    let dtf = 0;
    for (const [sku, e] of Object.entries(SORTIMENT)) {
      if (e.technik.length !== 1 || ["001", "015", "051"].includes(sku))
        continue;
      const fam = String(CATALOG[sku]?.familyId ?? "");
      if (isSublimationOnlyFamily(fam)) continue;
      expect(getPrintMethod(sku), `SKU ${sku}`).toBe(e.technik[0]);
      if (e.technik[0] === "dtf") dtf++;
    }
    expect(dtf).toBeGreaterThan(0);
  });

  test("DTF-Druckblatt ist transparent und PNG", () => {
    expect(PRINT_METHODS.dtf.sheetBackground).toBeNull();
    expect(PRINT_METHODS.dtf.sheetFormat).toBe("png");
    expect(PRINT_METHODS.sublimation.sheetBackground).toBe("#ffffff");
    expect(PRINT_METHODS.sublimation.sheetFormat).toBe("jpeg");
  });
});
