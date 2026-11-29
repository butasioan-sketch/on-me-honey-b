import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

// Ende-zu-Ende-Bestellung gegen ein echtes Deployment (Stripe im TESTMODUS):
// Motiv speichern → Checkout → Stripe-Testkarte → Webhook speichert Bestellung →
// Admin sieht sie, Druck-PDF ist vollständig → Bestellung wird storniert.
// Nur bewusst starten: LIVE_ORDER_TEST=1, BASE_URL, ADMIN_PASSWORD (per `vercel env run`).
// Niemals mit Stripe-Live-Schlüssel ausführen.

const AN = process.env.LIVE_ORDER_TEST === "1" && !!process.env.ADMIN_PASSWORD;
const admin = () =>
  "Basic " +
  Buffer.from(`admin:${process.env.ADMIN_PASSWORD}`).toString("base64");

test.describe("Live-Bestellung mit Admin-Prüfung", () => {
  test.skip(!AN, "nur mit LIVE_ORDER_TEST=1 und ADMIN_PASSWORD");

  test("Bestellung 001 wird bezahlt, im Admin gespeichert, PDF erzeugt, storniert", async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000);
    const image = await readFile(
      resolve(__dirname, "../../public/airfit-front-t.png"),
    );
    const d = await request.post("/api/designs", {
      data: {
        front: `data:image/png;base64,${image.toString("base64")}`,
        productId: "1",
      },
    });
    expect(d.ok()).toBeTruthy();
    const { id: designId } = await d.json();

    const c = await request.post("/api/payments/create-checkout", {
      data: {
        locale: "de",
        items: [
          {
            productId: "1",
            name: "AirFit Pro",
            size: "M",
            color: "Weiß",
            quantity: 1,
            designId,
          },
        ],
      },
    });
    expect(c.ok(), await c.text()).toBeTruthy();
    const checkout = await c.json();
    const url: string = checkout.url;
    expect(url).toContain("checkout.stripe.com");
    expect(url).toContain("cs_test_"); // Sicherung: nur Testmodus

    await page.goto(url);
    await page.locator("#email").fill("testkauf@example.com");
    const card = page.locator("#payment-method-accordion-item-title-card");
    if (await card.count()) await card.click();
    await page.locator("#cardNumber").fill("4242424242424242");
    await page.locator("#cardExpiry").fill("12 / 34");
    await page.locator("#cardCvc").fill("123");
    await page.locator("#billingName").fill("Test Kauf");
    for (const [sel, val] of [
      ["#shippingName", "Test Kauf"],
      ["#shippingAddressLine1", "Teststraße 1"],
      ["#shippingPostalCode", "10115"],
      ["#shippingLocality", "Berlin"],
    ] as const) {
      const f = page.locator(sel);
      if (await f.count()) await f.fill(val);
    }
    const country = page.locator("#shippingCountry, #billingCountry").first();
    if (await country.count()) await country.selectOption("DE").catch(() => {});
    await page.locator(".SubmitButton, button[type=submit]").first().click();
    await page.waitForURL((u) => !u.hostname.includes("stripe.com"), {
      timeout: 90_000,
    });

    // Webhook speichert die Bestellung; im Admin per Liste suchen
    let order: { id: string; status: string; designId?: string } | undefined;
    await expect
      .poll(
        async () => {
          const r = await request.get("/api/orders?limit=10", {
            headers: { authorization: admin() },
          });
          if (!r.ok()) return `HTTP ${r.status()}`;
          const body = await r.json();
          const list = Array.isArray(body) ? body : (body.orders ?? []);
          order = (list as (typeof order)[]).find(
            (o) => o && JSON.stringify(o).includes(designId),
          );
          return order?.status ?? "fehlt";
        },
        { timeout: 90_000, intervals: [3000] },
      )
      .toBe("paid");

    const pdf = await request.get(`/api/orders/${order!.id}/print-pdf`, {
      headers: { authorization: admin() },
    });
    expect(pdf.ok()).toBeTruthy();
    const doc = await PDFDocument.load(await pdf.body());
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);

    const cancel = await request.patch("/api/orders", {
      headers: { authorization: admin() },
      data: { id: order!.id, status: "cancelled" },
    });
    expect(cancel.ok()).toBeTruthy();
    console.log(
      `Testbestellung ${order!.id}: bezahlt, PDF ${doc.getPageCount()} Seiten, storniert`,
    );
  });
});
