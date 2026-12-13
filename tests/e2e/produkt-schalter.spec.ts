import { test, expect } from "@playwright/test";

/**
 * Produkt-Schalter im Admin (/admin/products). Schreibt in die Datenbank (Tabelle
 * produkt_schalter, Migration 005) und läuft deshalb nur bewusst:
 *   E2E_SCHALTER=1 ADMIN_PASSWORD=… npx playwright test produkt-schalter
 * Geschaltet wird SKU 003 (laut Release-Gate nicht kaufbar), danach wird der alte Zustand
 * wiederhergestellt. Nie gegen Production laufen lassen.
 */
const SKU = "003";

test.describe("Produkt-Schalter (Admin)", () => {
  test.skip(
    !process.env.E2E_SCHALTER || !process.env.ADMIN_PASSWORD,
    "Nur mit E2E_SCHALTER=1 und ADMIN_PASSWORD (schreibt in die DB)",
  );

  test.use({
    httpCredentials: {
      username: "admin",
      password: process.env.ADMIN_PASSWORD ?? "",
    },
  });

  test("öffentliche API liefert die Liste der ausgeschalteten SKUs", async ({
    request,
  }) => {
    const res = await request.get("/api/produkt-schalter");
    expect(res.ok()).toBeTruthy();
    const data = (await res.json()) as { aus: unknown };
    expect(Array.isArray(data.aus)).toBe(true);
    expect(res.headers()["cache-control"]).toContain("s-maxage=30");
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
