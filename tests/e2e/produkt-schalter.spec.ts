import { test, expect } from "@playwright/test";

/**
 * Produkt-Schalter im Admin (/admin/products). Schreibt in die Datenbank (Tabelle
 * produkt_schalter, Migration 005) und läuft deshalb nur bewusst:
 *   E2E_SCHALTER=1 ADMIN_PASSWORD=… npx playwright test produkt-schalter
 * Geschaltet wird SKU 003 (laut Release-Gate nicht kaufbar), danach wird der alte Zustand
 * wiederhergestellt. Nie gegen Production laufen lassen.
 */
const SKU = "003";
// Gegen eine Vorschau gilt deren eigenes Passwort (ADMIN_PASSWORD_PREVIEW in .env.local)
const ADMIN =
  process.env.ADMIN_PASSWORD_PREVIEW || process.env.ADMIN_PASSWORD || "";

test.describe("Produkt-Schalter (Admin)", () => {
  test.skip(
    !process.env.E2E_SCHALTER || !ADMIN,
    "Nur mit E2E_SCHALTER=1 und ADMIN_PASSWORD (schreibt in die DB)",
  );

  test.use({
    httpCredentials: {
      username: "admin",
      password: ADMIN,
    },
  });

  test("öffentliche API liefert die Liste der ausgeschalteten SKUs", async ({
    request,
  }) => {
    const res = await request.get("/api/produkt-schalter");
    expect(res.ok()).toBeTruthy();
    const data = (await res.json()) as { aus: unknown };
    expect(Array.isArray(data.aus)).toBe(true);
    // s-maxage wertet nur das Vercel-CDN aus; beim Client kommt "public" an (geprüft 13.12.)
    expect(res.headers()["cache-control"]).toContain("public");
  });

  test("Schalter aus und wieder ein, Status als Text, API folgt", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/admin/products");
    const schalter = page.getByTestId(`schalter-${SKU}`);
    await expect(schalter).toHaveAttribute("role", "switch");
    test.skip(
      await schalter.isDisabled(),
      "Schalter-Tabelle nicht erreichbar (Migration 005 fehlt?)",
    );

    const vorher = await schalter.getAttribute("aria-checked");
    const zeile = page.locator("tr", { has: schalter });
    try {
      if (vorher !== "true") {
        await schalter.click();
        await expect(schalter).toHaveAttribute("aria-checked", "true");
      }
      await expect(zeile.getByText("Ein", { exact: true })).toBeVisible();

      await schalter.click();
      await expect(schalter).toHaveAttribute("aria-checked", "false");
      await expect(zeile.getByText("Aus", { exact: true })).toBeVisible();
      await expect(zeile.getByRole("alert")).toHaveCount(0);

      // Nach dem Neuladen bleibt der Zustand (aus der DB, nicht nur optimistisch)
      await page.reload();
      await expect(page.getByTestId(`schalter-${SKU}`)).toHaveAttribute(
        "aria-checked",
        "false",
      );
      // Öffentliche API: CDN darf bis zu 30 s alt liefern (s-maxage=30)
      await expect
        .poll(
          async () => {
            const api = await request.get("/api/produkt-schalter");
            return ((await api.json()) as { aus: string[] }).aus;
          },
          { timeout: 60_000, intervals: [2_000, 5_000] },
        )
        .toContain(SKU);
    } finally {
      // Ursprungszustand wiederherstellen
      const s = page.getByTestId(`schalter-${SKU}`);
      const jetzt = await s.getAttribute("aria-checked");
      const soll = vorher === "false" ? "false" : "true";
      if (jetzt !== soll) {
        await s.click();
        await expect(s).toHaveAttribute("aria-checked", soll);
      }
    }
  });

  test("Release-Gate-Spalte zeigt Kaufbarkeit unabhängig vom Schalter", async ({
    page,
  }) => {
    await page.goto("/admin/products");
    const zeile = page.locator("tr", {
      has: page.getByTestId(`schalter-${SKU}`),
    });
    await expect(zeile.getByText("nicht freigegeben")).toBeVisible();
  });
});

/**
 * Wirkung im Shop mit einem KAUFBAREN Produkt (001 Tee): aus → API-Liste, Produktseite gesperrt,
 * Checkout 400 produkt_ausgeschaltet; danach wieder ein. Nur mit E2E_SCHALTER_SHOP=1 (Vorschau!).
 */
test.describe("Produkt-Schalter: Wirkung im Shop", () => {
  test.skip(
    !process.env.E2E_SCHALTER_SHOP || !ADMIN,
    "Nur mit E2E_SCHALTER_SHOP=1 (schaltet 001 kurz aus – nie gegen Production)",
  );

  test("001 aus: unsichtbar, Produktseite gesperrt, Checkout lehnt ab; danach wieder ein", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(360_000);
    const auth = {
      Authorization: `Basic ${Buffer.from(`admin:${ADMIN}`).toString("base64")}`,
      Origin: baseURL ?? "",
      "Content-Type": "application/json",
    };
    const schalte = (aktiv: boolean) =>
      request.patch("/admin/api/produkt-schalter", {
        headers: auth,
        data: { sku: "001", aktiv },
      });
    expect(baseURL).not.toContain("on-me-honey-b.vercel.app");
    try {
      const aus = await schalte(false);
      expect(aus.status(), await aus.text()).toBe(200);

      // öffentliche Liste (CDN bis 30 s) – mit Cache-Brecher
      await expect
        .poll(
          async () =>
            (
              await (
                await request.get(`/api/produkt-schalter?t=${Date.now()}`)
              ).json()
            ).aus,
          { timeout: 60_000 },
        )
        .toContain("001");

      const kauf = await request.post("/api/payments/create-checkout", {
        data: {
          paymentMethod: "card",
          items: [
            {
              productId: "1",
              designId: "e2e-schalter",
              quantity: 1,
              size: "M",
            },
          ],
        },
      });
      expect(kauf.status()).toBe(400);
      expect((await kauf.json()).code).toBe("produkt_ausgeschaltet");

      // Die Produktseite liest /api/produkt-schalter ohne Cache-Brecher (CDN: s-maxage 30 + SWR 60).
      await expect
        .poll(
          async () =>
            (await (await request.get("/api/produkt-schalter")).json()).aus,
          { timeout: 120_000, intervals: [5_000] },
        )
        .toContain("001");
      await page.goto(`/product/1?t=${Date.now()}`);
      await expect(page.getByTestId("produkt-nicht-verfuegbar")).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      const ein = await schalte(true);
      expect(ein.status(), await ein.text()).toBe(200);
    }
    await expect
      .poll(
        async () =>
          (
            await (
              await request.get(`/api/produkt-schalter?t=${Date.now()}`)
            ).json()
          ).aus,
        { timeout: 60_000 },
      )
      .not.toContain("001");
  });
});
