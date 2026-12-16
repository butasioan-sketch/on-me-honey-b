import { test, expect } from "@playwright/test";

test("Konto zeigt Gästen das Anmeldeformular", async ({ page }) => {
  await page.goto("/konto");
  await expect(
    page.getByRole("main").locator('input[type="email"]'),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Anmeldelink anfordern" }),
  ).toBeVisible();
});
