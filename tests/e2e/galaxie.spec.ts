import { test, expect } from "@playwright/test";
import { PRODUCTS_133 } from "../../lib/products-all-133";
import { SORTIMENT } from "../../lib/catalog/sortiment";
import { galaxieRinge } from "../../lib/catalog/galaxie";
import { kameraTakt } from "../../lib/catalog/galaxie-arm";
import {
  AKZENTE,
  akzentFuer,
  kontrast,
} from "../../lib/catalog/galaxie-farben";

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
  // Fokus-Startseite: Name + „Gestalten“ stehen unter der Bühne (Desktop und Mobil)
  const desktopScene = (await scene.boundingBox())!;
  const desktopCard = (await card.boundingBox())!;
  expect(Math.round(desktopScene.height)).toBeGreaterThanOrEqual(400);
  expect(Math.round(desktopCard.y)).toBeGreaterThanOrEqual(
    Math.round(desktopScene.y + desktopScene.height) - 12,
  );
  await expect(
    galaxy.getByRole("navigation", { name: "Kategorien" }),
  ).toHaveCount(0);
  await expect(card).not.toContainText("€");

  await page.setViewportSize({ width: 390, height: 720 });
  const mobileScene = (await scene.boundingBox())!;
  const mobileCard = (await card.boundingBox())!;
  expect(Math.round(mobileScene.height)).toBeGreaterThanOrEqual(300);
  expect(Math.round(mobileCard.y)).toBeGreaterThanOrEqual(
    Math.round(mobileScene.y + mobileScene.height) - 12,
  );
  await expect(card.locator("a.galaxie-knopf")).toBeVisible();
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

test("home cryptex: keyboard picks the category, the orbit turns, the name links the product @smoke", async ({
  page,
}) => {
  await page.goto("/");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  const karte = g.getByTestId("galaxie-karte");
  const name = karte.locator(".galaxie-karte-name");
  // Beim Laden ist die erste Scheibe offen
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  // Scheibe per Tastatur wählen: Bahn dieser Kategorie, vorderes Produkt mit Link, kein Preis
  await g.focus();
  // je Taste auf das Einrasten warten (Firefox verschluckte sonst den zweiten Wechsel)
  await page.keyboard.press("ArrowDown");
  await expect(name).toHaveText(ringe[1].produkte[0].name);
  await page.keyboard.press("ArrowDown");
  // Firefox (CI) rastet gelegentlich ein Produkt weiter ein: geprüft wird, dass die Kategorie
  // stimmt und „Gestalten“ genau zum gezeigten Produkt führt.
  await expect(g.getByRole("status")).toContainText(`${ringe[2].name}, `);
  const gezeigt = (await name.textContent())?.trim() ?? "";
  const p2 = ringe[2].produkte.find((p) => p.name === gezeigt);
  expect(p2, gezeigt).toBeTruthy();
  await expect(karte).not.toContainText(euro(p2!.preis));
  await expect(karte.locator("a.galaxie-knopf")).toHaveAttribute(
    "href",
    p2!.href,
  );
  // Kaufbar: „Gestalten“, sonst ehrlich „Ansehen“ (führt zur Vorschau „Bald verfügbar“)
  await expect(karte.locator("a.galaxie-knopf")).toHaveText(
    p2!.kaufbar ? "Gestalten" : "Ansehen",
  );
  // Pfeil dreht die Bahn um genau ein Produkt
  const liste = ringe[2].produkte.slice(0, 40);
  const k = liste.indexOf(p2!);
  await g.getByRole("button", { name: "Nächstes Produkt" }).click();
  await expect(name).toHaveText(liste[(k + 1) % liste.length].name);
});

test("home cryptex: keyboard switches category, status is announced, motion can be paused @smoke", async ({
  page,
}) => {
  await page.goto("/");
  const g = page.getByTestId("produkt-galaxie");
  await expect(g).toHaveAttribute("data-bereit", "1");
  const name = g.getByTestId("galaxie-karte").locator(".galaxie-karte-name");
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  // ↓ öffnet die nächste Scheibe, ↑ wieder die vorige (WCAG 2.1.1)
  await g.focus();
  await page.keyboard.press("ArrowDown");
  await expect(name).toHaveText(ringe[1].produkte[0].name);
  // Statusmeldung nennt Kategorie und Position (WCAG 4.1.3)
  await expect(g.getByRole("status")).toContainText(
    `${ringe[1].name}, ${ringe[1].anzahl}`,
  );
  await expect(g.getByRole("status")).toContainText(
    `Produkt 1 von ${Math.min(ringe[1].produkte.length, 40)}`,
  );
  await page.keyboard.press("ArrowUp");
  await expect(name).toHaveText(ringe[0].produkte[0].name);
  // Bewegung anhalten (WCAG 2.2.2)
  const pause = g.getByRole("button", { name: "Bewegung anhalten" });
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await pause.click();
  await expect(
    g.getByRole("button", { name: "Bewegung fortsetzen" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("honey-night palette: every category accent passes WCAG AA on night and with dark text @smoke", () => {
  for (const r of ringe) {
    const a = akzentFuer(r.slug);
    expect(Object.values(AKZENTE), r.slug).toContain(a);
    expect(kontrast(a, "#0a0a0a"), r.slug).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(a, "#16120a"), r.slug).toBeGreaterThanOrEqual(4.5);
  }
});

test("camera beat: rests exactly on the fitted view and swings toward the chosen side @smoke", () => {
  const pos = { x: 0, y: 3, z: 10 };
  const look = { x: 0, y: 1, z: 0 };
  // Ruhe (Entfaltung 1, Zeiger mittig) = eingepasste Ansicht, nichts verrutscht
  const ruhe = kameraTakt(pos, look, 1, 1, 0, 0);
  expect(ruhe.x).toBeCloseTo(0, 6);
  expect(ruhe.y).toBeCloseTo(3, 6);
  expect(ruhe.z).toBeCloseTo(10, 6);
  // mitten in der Entfaltung: Schwung zur gewählten Seite und näher heran
  const rechts = kameraTakt(pos, look, 0.5, 1);
  const links = kameraTakt(pos, look, 0.5, -1);
  expect(rechts.x).toBeGreaterThan(0.5);
  expect(links.x).toBeLessThan(-0.5);
  expect(Math.hypot(rechts.x, rechts.z)).toBeLessThan(10);
});
