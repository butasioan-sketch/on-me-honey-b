import { test, expect } from "@playwright/test";
import { SORTIMENT } from "../../lib/catalog/sortiment";
import { PRODUCTS_133 } from "../../lib/products-all-133";

// Sortiment 29.11.2026: Jede Produktseite zeigt Preis (PAngV), Produktdaten und ihr eigenes
// 3D-Modell; nichts davon ist ohne Testdruck kaufbar. Läuft lokal (CI) und gegen Preview/Prod
// (BASE_URL). Seiten per HTTP, damit alle SKUs in Minuten geprüft sind; 3D-Darstellung im
// Browser je Produktfamilie einmal.

const skus = Object.keys(SORTIMENT).filter((s) => s !== "001" && s !== "015");
const euro = (v: number) => v.toFixed(2).replace(".", ",");

test("every sortiment page shows price, details and its own GLB @smoke", async ({
  request,
}) => {
  test.setTimeout(600_000);
  const fehler: string[] = [];
  for (const sku of skus) {
    const e = SORTIMENT[sku];
    const res = await request.get(`/product/${sku}`);
    if (res.status() !== 200) {
      fehler.push(`${sku}: HTTP ${res.status()}`);
      continue;
    }
    const html = await res.text();
    if (!html.includes(euro(e.vk)))
      fehler.push(`${sku}: Preis ${euro(e.vk)} fehlt`);
    if (!html.includes("inkl. MwSt."))
      fehler.push(`${sku}: PAngV-Hinweis fehlt`);
    if (!html.includes("Bald verfügbar"))
      fehler.push(`${sku}: „Bald verfügbar“ fehlt`);
    const glb = await request.get(`/models/sku/${sku}-v1.glb`);
    const body = await glb.body();
    if (glb.status() !== 200 || body.toString("ascii", 0, 4) !== "glTF")
      fehler.push(`${sku}: GLB fehlt oder ungültig (${glb.status()})`);
    const img = await request.get(`/products/${sku}/glb.webp`);
    if (img.status() !== 200)
      fehler.push(`${sku}: Vorschaubild ${img.status()}`);
  }
  expect(fehler).toEqual([]);
});

test("category pages list sortiment prices @smoke", async ({ request }) => {
  const fehler: string[] = [];
  for (const cat of [...new Set(PRODUCTS_133.map((p) => p.category))]) {
    const html = await (await request.get(`/categories/${cat}`)).text();
    for (const p of PRODUCTS_133.filter(
      (x) => x.category === cat && SORTIMENT[x.sku],
    )) {
      if (!html.includes(euro(SORTIMENT[p.sku].vk)))
        fehler.push(`${cat}/${p.sku}: Preis fehlt`);
    }
  }
  expect(fehler).toEqual([]);
});

// je Familie ein Vertreter: 3D-Canvas, Upload-Feld, kein Foto, kein Kaufknopf
const proFamilie = [
  ...new Map(
    PRODUCTS_133.filter((p) => skus.includes(p.sku)).map((p) => [
      p.family,
      p.sku,
    ]),
  ).values(),
];

for (const sku of proFamilie) {
  test(`${sku}: 3D-Modell, Upload und Produktdaten im Browser @smoke`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const asset = `/models/sku/${sku}-v1.glb`;
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === asset,
    );
    await page.goto(`/product/${sku}`);
    expect((await response).ok()).toBe(true);
    await expect(page.locator('[data-testid="glb-viewer"] canvas')).toBeVisible(
      { timeout: 30000 },
    );
    await expect(
      page.getByRole("button", { name: /Bild hierher ziehen/ }),
    ).toBeVisible();
    await expect(page.getByTestId("catalog-price")).toContainText(
      euro(SORTIMENT[sku].vk),
    );
    await expect(page.locator(".catalog-details")).toContainText(
      SORTIMENT[sku].rohling.slice(0, 12),
    );
    await expect(
      page.locator(
        'main img[src*="/products/"]:not([data-testid="produkt-ansicht"])',
      ),
    ).toHaveCount(0);
    // KI-Beispielansicht: wenn vorhanden, dann gekennzeichnet
    if (SORTIMENT[sku].ansichten.length > 0) {
      await expect(page.getByTestId("produkt-ansicht")).toBeVisible();
      await expect(
        page.getByText(/KI-generierte Beispielansicht/),
      ).toBeVisible();
    }
    await expect(
      page.getByRole("button", { name: /in den warenkorb|jetzt kaufen/i }),
    ).toHaveCount(0);
  });
}
