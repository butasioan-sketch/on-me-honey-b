import { test, expect } from "@playwright/test";

// Bildschirmgrößen (Jonny 16.12.2026): „die Auflösung soll sich an jedes Gerät selbst anpassen“.
// Startseite mit Waben-Cryptex auf 11 Größen vom kleinen Handy bis Full HD:
// kein seitlicher Überlauf, alle Waben im Bild, Waben überdecken die Bühne nicht,
// Bühne groß genug, Produktkarte unter der Bühne, keine JS-Fehler.
const GROESSEN: [string, number, number][] = [
  ["Handy klein", 320, 568],
  ["Handy", 360, 740],
  ["iPhone", 390, 844],
  ["Handy groß", 430, 932],
  ["Handy quer", 740, 360],
  ["Tablet", 768, 1024],
  ["Tablet quer", 1024, 768],
  ["Laptop flach", 1280, 720],
  ["Laptop", 1366, 768],
  ["Desktop", 1440, 900],
  ["Full HD", 1920, 1080],
];

// Ein Browser reicht: Layout ist CSS, und 11 Größen × 3 Browser kosten nur Laufzeit
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
);

for (const [name, w, h] of GROESSEN) {
  test(`Startseite passt auf ${name} (${w}×${h}) @smoke`, async ({ page }) => {
    const fehler: string[] = [];
    page.on("pageerror", (e) => fehler.push(e.message));
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await expect(page.locator(".wabe")).toHaveCount(8, { timeout: 20000 });
    await expect(page.getByTestId("galaxie-karte")).toBeVisible();
    const m = await page.evaluate(() => {
      const R = (e: Element | null) => e!.getBoundingClientRect();
      const waben = [...document.querySelectorAll(".wabe")].map(R);
      const buehne = R(document.querySelector(".galaxie-buehne"));
      const karte = R(document.querySelector("[data-testid=galaxie-karte]"));
      return {
        ueberlauf: document.documentElement.scrollWidth - window.innerWidth,
        wabenLinks: Math.min(...waben.map((r) => r.left)),
        wabenRechts: Math.max(...waben.map((r) => r.right)),
        wabenUnten: Math.max(...waben.map((r) => r.bottom)),
        buehneOben: buehne.top,
        buehneHoehe: buehne.height,
        karteOben: karte.top,
        breite: window.innerWidth,
      };
    });
    expect(m.ueberlauf, "seitlicher Überlauf").toBeLessThanOrEqual(0);
    expect(m.wabenLinks, "Waben links im Bild").toBeGreaterThanOrEqual(-1);
    expect(m.wabenRechts, "Waben rechts im Bild").toBeLessThanOrEqual(
      m.breite + 1,
    );
    expect(m.wabenUnten, "Waben über der Bühne").toBeLessThanOrEqual(
      m.buehneOben + 2,
    );
    expect(m.buehneHoehe, "Bühnenhöhe").toBeGreaterThanOrEqual(
      Math.min(300, h * 0.5),
    );
    expect(m.karteOben, "Karte unter der Bühne").toBeGreaterThanOrEqual(
      m.buehneOben + m.buehneHoehe - 12,
    );
    expect(fehler, "JS-Fehler").toEqual([]);
  });
}

for (const pfad of ["/cart", "/so-gehts"]) {
  test(`${pfad} läuft auf dem kleinsten Handy nicht seitlich über @smoke`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(pfad);
    await expect(page.locator("h1").first()).toBeVisible();
    const ueberlauf = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(ueberlauf).toBeLessThanOrEqual(0);
  });
}
