import { test, expect } from "@playwright/test";

test.describe("Smoke Tests", () => {
  test("homepage loads @smoke", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ON ME HONEY B|Essential Collection/i);
  });

  test("homepage shows only the product stage, no ad sections @smoke", async ({
    page,
  }) => {
    // Jonny 15.12.2026 (Mockup v2): Produkte im Mittelpunkt, Werbe-Sektionen entfernt
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId("produkt-galaxie")).toBeVisible();
    for (const weg of [
      "Entdecke alle Kategorien",
      "Gemacht für draußen",
      "Dein Motiv. Dein Statement.",
    ]) {
      await expect(page.getByText(weg)).toHaveCount(0);
    }
    await expect(page.locator("#essential-set")).toHaveCount(0);
    // Bewertungen, Kacheln und Footer-Pflichtlinks bleiben
    await expect(page.getByText("Sichere Kasse")).toBeVisible();
    await expect(page.locator('footer a[href="/impressum"]')).toBeVisible();
  });

  test("product page loads with h1 @smoke", async ({ page }) => {
    await page.goto("/product/1");

    // Wait for h1 to appear
    const h1 = page.locator("h1").first();
    await expect(h1).toBeVisible({ timeout: 10000 });

    // Should show product name (AirFit Pro or similar)
    await expect(h1).toContainText(/AirFit|T-Shirt/i);
  });

  test("product page has size buttons @smoke", async ({ page }) => {
    await page.goto("/product/1");

    // Size selection should exist
    const sizeButtons = page
      .locator("button")
      .filter({ hasText: /^(S|M|L|XL)$/ });
    await expect(sizeButtons.first()).toBeVisible({ timeout: 10000 });
  });

  // Prices and names appear more than once. Assert the heading and the page text.
  test("/product/1 shows 44.99 and AirFit @smoke", async ({ page }) => {
    await page.goto("/product/1");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /AirFit/i,
    );
    await expect(page.locator("body")).toContainText(/44[.,]99/);
  });

  test("/product/2 shows 39.99 and Shorts @smoke", async ({ page }) => {
    await page.goto("/product/2");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /Shorts/i,
    );
    await expect(page.locator("body")).toContainText(/39[.,]99/);
  });

  test("/product/001 is not 404 and contains AirFit @smoke", async ({
    page,
  }) => {
    const response = await page.goto("/product/001");
    expect(response?.status()).not.toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /AirFit/i,
    );
  });

  test("/product/015 is not 404 and contains Shorts @smoke", async ({
    page,
  }) => {
    const response = await page.goto("/product/015");
    expect(response?.status()).not.toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /Shorts/i,
    );
  });

  test("/product/051 title is Dekokissenbezüge, not AirFit @smoke", async ({
    page,
  }) => {
    const response = await page.goto("/product/051");
    expect(response?.status()).not.toBe(404);
    await expect(page).toHaveTitle(/Dekokissenbezüge/);
    await expect(page).not.toHaveTitle(/AirFit/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Dekokissenbezüge",
    );
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText(
      /AirFit/,
    );
  });

  test("/product/999 returns 404 @smoke", async ({ page }) => {
    const response = await page.goto("/product/999");
    expect(response?.status()).toBe(404);
  });

  // PR 2: No platypus on homepage
  test("homepage does not contain platypus @smoke", async ({ page }) => {
    await page.goto("/");
    const content = await page.content();
    expect(content.toLowerCase()).not.toContain("platypus");
  });

  test("season pages and /geschenke return 200, unknown season 404 @smoke", async ({
    request,
  }) => {
    for (const path of [
      "/saison/valentinstag",
      "/saison/ostern",
      "/saison/weihnachten",
      "/geschenke",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
    }
    const unknown = await request.get("/saison/fasching");
    expect(unknown.status()).toBe(404);
  });

  test("header shows only the essentials @smoke", async ({ page }) => {
    // Jonny 16.12.2026: oben nur Produkte, Sprache, Warenkorb (Rest steht im Footer)
    await page.goto("/");
    const desktop = page.locator("header a.cx-knopf");
    const burger = page.getByRole("button", { name: /menü|menu/i });
    await expect(
      desktop.first().or(burger).filter({ visible: true }).first(),
    ).toBeVisible();
    if (await desktop.first().isVisible()) {
      await expect(desktop).toHaveCount(1);
      await expect(
        page.locator('header a.cx-knopf[href="/categories"]'),
      ).toBeVisible();
    } else {
      await burger.click();
      await expect(page.locator(".mobile-menu a")).toHaveCount(2);
      await expect(
        page.locator('.mobile-menu a[href="/categories"]'),
      ).toBeVisible();
    }
  });

  test("/geschenke lists only buyable products @smoke", async ({ page }) => {
    await page.goto("/geschenke");
    const cards = page.locator(".live-product-card");
    await expect(cards).toHaveCount(2);
    await expect(
      page.locator('.live-product-card[href="/product/1"]'),
    ).toBeVisible();
    await expect(
      page.locator('.live-product-card[href="/product/2"]'),
    ).toBeVisible();
  });

  test("every homepage category slug reaches a real category @smoke", async ({
    page,
    request,
  }) => {
    const categories = [
      ["bekleidung", "A"],
      ["taschen", "B"],
      ["wohnen", "C"],
      ["geschenke", "D"],
      ["tassen", "E"],
      ["caps", "F"],
      ["teller", "G"],
      ["stifte", "H"],
      // Schuhe (I) seit 29.11.2026 ohne Produkte → entfällt
    ];
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Cryptex: je Kategorie eine Scheibe; ↓ öffnet die nächste, der Status nennt die Kategorie
    const galaxie = page.getByTestId("produkt-galaxie");
    await expect(galaxie).toHaveAttribute("data-bereit", "1");
    await galaxie.focus();
    for (let i = 0; i < categories.length; i++) {
      if (i > 0) await page.keyboard.press("ArrowDown");
      await expect(galaxie.getByRole("status")).toContainText(", ");
    }
    // Schuhe (seit 29.11.2026 ohne Produkte) gibt es nicht mehr
    expect((await request.get("/categories/I")).status()).toBe(404);
    await Promise.all(
      categories.map(async ([slug, id]) => {
        const path = `/categories/${slug}`;
        const response = await request.get(path, { maxRetries: 1 });
        expect(response.status(), slug).toBe(200);
        expect(new URL(response.url()).pathname, slug).toBe(
          `/categories/${id}`,
        );
        expect(await response.text(), slug).not.toContain(
          "Kategorie nicht gefunden",
        );
      }),
    );
  });

  test("season and gift pages follow the chosen locale @smoke", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("on_me_honey_b_locale", "en"),
    );
    await page.goto("/saison/weihnachten");
    await expect(page.locator("h1")).toContainText("Christmas gifts");
    await page.goto("/geschenke");
    await expect(page.locator("h1")).toContainText("Gifts with your design");
    await expect(page.locator(".live-product-card").first()).toContainText(
      "Design now",
    );
  });

  test("homepage shows GLB renderings instead of product photos @smoke", async ({
    page,
  }) => {
    await page.goto("/");
    // Seit 15.12. (Fokus-Startseite) zeigt die Startseite Produkte nur noch in der 3D-Szene
    // (GLB-Champion + GLB-Medaillons), keine Produktfotos im HTML.
    await expect(page.getByTestId("produkt-galaxie")).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain("airfit-front-t.png");
    expect(html).not.toMatch(/\/products\/\d{3}\/front\./);
  });
});
