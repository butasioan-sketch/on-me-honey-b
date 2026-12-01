import { test, expect } from "@playwright/test";
import { PRODUCTS_133 } from "../../lib/products-all-133";
import { SORTIMENT } from "../../lib/catalog/sortiment";
import { galaxieRinge } from "../../lib/catalog/galaxie";

// Produkt-Galaxie (Jonny 29.11.2026): Logo in der Mitte, Kategorien als drehbare Bahnen.
const euro = (v: number) => v.toFixed(2).replace(".", ",");
const ringe = galaxieRinge();

test("galaxy data: every category ring holds its sortiment products with price and medallion @smoke", () => {
  expect(ringe.length).toBe(new Set(PRODUCTS_133.map((p) => p.category)).size);
  for (const r of ringe) {
    for (const p of r.produkte) {
      expect(p.preis, p.sku).toBe(SORTIMENT[p.sku].vk);
      expect(p.medaillon, p.sku).toMatch(
        /^\/products\/\d{3}\/medaillon-(weiss|schwarz)\.webp$/,
      );
    }
  }
});

test("all products page shows the galaxy with logo canvas, categories and a price card @smoke", async ({
  page,
  request,
}) => {
  await page.goto("/categories");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g.getByRole("heading", { level: 1 })).toHaveText(
    `${PRODUCTS_133.length} Produkte`,
  );
  await expect(
    g.getByRole("navigation", { name: "Kategorien" }).getByRole("button"),
  ).toHaveCount(ringe.length);
  await expect(g.locator("canvas")).toBeVisible({ timeout: 20000 });
  const karte = g.getByTestId("galaxie-karte");
  await expect(karte).toContainText(ringe[0].produkte[0].name);
  await expect(karte).toContainText(euro(ringe[0].produkte[0].preis));
  // Medaillons, Markenlogo und die Sonne in der Mitte werden ausgeliefert
  expect((await request.get("/logo-galaxie.webp")).ok()).toBe(true);
  expect((await request.get("/models/sonne.glb")).ok()).toBe(true);
  expect((await request.get(ringe[0].produkte[0].medaillon)).ok()).toBe(true);
});

test("galaxy gives the scene its own space on desktop and mobile @smoke", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const galaxy = page.getByTestId("produkt-galaxie");
  const scene = galaxy.locator(".galaxie-buehne");
  const card = galaxy.getByTestId("galaxie-karte");
  const desktopScene = (await scene.boundingBox())!;
  const desktopCard = (await card.boundingBox())!;
  expect(Math.round(desktopScene.height)).toBeGreaterThanOrEqual(180);
  expect(Math.round(desktopCard.x)).toBeGreaterThanOrEqual(
    Math.round(desktopScene.x + desktopScene.width),
  );

  await page.setViewportSize({ width: 390, height: 720 });
  const mobileScene = (await scene.boundingBox())!;
  const mobileCard = (await card.boundingBox())!;
  expect(Math.round(mobileScene.height)).toBeGreaterThanOrEqual(180);
  expect(Math.round(mobileCard.y)).toBeGreaterThanOrEqual(
    Math.round(mobileScene.y + mobileScene.height),
  );
  await expect(
    card.getByRole("button", { name: "Scheibe öffnen" }),
  ).toBeVisible();
});

test("galaxy turns with arrow button, keyboard and category buttons @smoke", async ({
  page,
}) => {
  await page.goto("/categories");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  const name = g.getByTestId("galaxie-karte").locator(".galaxie-karte-name");
  const knopf = g.getByTestId("galaxie-karte").locator("a.galaxie-knopf");
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  await g.getByRole("button", { name: "Nächstes Produkt" }).click();
  await expect(name).toHaveText(ringe[0].produkte[1].name);
  await g.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  const tassen = ringe.findIndex((r) => r.id === "E");
  await g
    .getByRole("navigation", { name: "Kategorien" })
    .getByRole("button")
    .nth(tassen)
    .click();
  await expect(name).toHaveText(ringe[tassen].produkte[0].name);
  await expect(knopf).toHaveAttribute("href", "/categories/E");
});

test("category page galaxy links the front product with its real price @smoke", async ({
  page,
}) => {
  const ring = ringe.find((r) => r.id === "A")!;
  await page.goto("/categories/A");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  await expect(g.getByRole("heading", { level: 1 })).toContainText(
    "Bekleidung",
  );
  const karte = g.getByTestId("galaxie-karte");
  const knopf = karte.locator("a.galaxie-knopf");
  await expect(karte).toContainText(euro(ring.produkte[0].preis));
  await expect(knopf).toHaveAttribute("href", ring.produkte[0].href);
  await g.getByRole("button", { name: "Nächstes Produkt" }).click();
  await expect(knopf).toHaveAttribute("href", ring.produkte[1].href);
});

test("fast clicks during the turn animation move exactly one product each @smoke", async ({
  page,
}) => {
  await page.goto("/categories");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  const name = g.getByTestId("galaxie-karte").locator(".galaxie-karte-name");
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  const vor = g.getByRole("button", { name: "Nächstes Produkt" });
  // ohne Warten auf das Ende der Animation
  await vor.click();
  await vor.click();
  await expect(name).toHaveText(ringe[0].produkte[2].name);
  await g.getByRole("button", { name: "Vorheriges Produkt" }).click();
  await expect(name).toHaveText(ringe[0].produkte[1].name);
});

test("home cryptex: arrows pick a disc, opening shows its products, back and Escape close it @smoke", async ({
  page,
}) => {
  await page.goto("/");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  await expect(g).toHaveAttribute("data-cryptex", "zu");
  const karte = g.getByTestId("galaxie-karte");
  await expect(karte).toContainText(`Scheibe 01 von ${ringe.length}`);
  await expect(karte).toContainText(ringe[0].name);
  // geschlossen wählen die Pfeile die Scheibe, nicht das Produkt
  await g.getByRole("button", { name: "Nächste Kategorie" }).click();
  await expect(karte).toContainText(ringe[1].name);
  await karte.getByRole("button", { name: "Scheibe öffnen" }).click();
  await expect(g).toHaveAttribute("data-cryptex", "offen");
  const name = karte.locator(".galaxie-karte-name");
  await expect(name).toHaveText(ringe[1].produkte[0].name);
  await expect(karte.locator("a.galaxie-knopf")).toHaveAttribute(
    "href",
    ringe[1].produkte[0].href,
  );
  await expect(karte).toContainText(euro(ringe[1].produkte[0].preis));
  // offen drehen die Pfeile die Bahn
  await g.getByRole("button", { name: "Nächstes Produkt" }).click();
  await expect(name).toHaveText(ringe[1].produkte[1].name);
  await g.getByRole("button", { name: /Zurück zum Cryptex/ }).click();
  await expect(g).toHaveAttribute("data-cryptex", "zu");
  // Pille öffnet direkt, Escape schließt
  await g
    .getByRole("navigation", { name: "Kategorien" })
    .getByRole("button", { name: ringe[2].name })
    .click();
  await expect(g).toHaveAttribute("data-cryptex", "offen");
  await expect(name).toHaveText(ringe[2].produkte[0].name);
  await g.focus();
  await page.keyboard.press("Escape");
  await expect(g).toHaveAttribute("data-cryptex", "zu");
});
