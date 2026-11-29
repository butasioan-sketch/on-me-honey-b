import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";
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
    const url: string = checkout.redirectUrl;
    expect(url).toContain("checkout.stripe.com");
    expect(url).toContain("cs_test_"); // Sicherung: nur Testmodus

    await page.goto(url);
    // Stripe Checkout (Stand 11/2026) rendert das Formular in (verschachtelten) iframes:
    // jedes Feld in dem Frame suchen, in dem es tatsächlich liegt.
    type Rolle = Parameters<Page["getByRole"]>[0];
    const feld = async (rolle: Rolle, name: RegExp, timeout = 30_000) => {
      const ende = Date.now() + timeout;
      while (Date.now() < ende) {
        for (const fr of page.frames()) {
          const l = fr.getByRole(rolle, { name }).first();
          if (await l.count().catch(() => 0)) return l;
        }
        await page.waitForTimeout(500);
      }
      throw new Error(`Feld nicht gefunden: ${rolle} ${name}`);
    };
    await (
      await feld("textbox", /^E-Mail|^Email/i)
    ).fill("testkauf@example.com");
    await (
      await feld("textbox", /Vollständiger Name|Full name/i)
    ).fill("Test Kauf");
    const adresse = await feld("combobox", /^Adresse|^Address/i);
    await adresse.fill("Teststraße 1");
    await page.waitForTimeout(1500);
    await page.keyboard.press("Escape");
    for (const [re, val] of [
      [/Postleitzahl|PLZ|ZIP|Postal/i, "10115"],
      [/^Ort|Stadt|City/i, "Berlin"],
    ] as const) {
      const f = await feld("textbox", re, 4000).catch(() => null);
      if (f) await f.fill(val);
    }
    await (await feld("button", /^Karte$|^Card$/i)).click();
    // maskierte Kartenfelder: exakte Feldnamen, Zeichen für Zeichen tippen (Stripe formatiert selbst)
    await (
      await feld("textbox", /^Kartennummer$|^Card number$/)
    ).pressSequentially("4242424242424242", { delay: 50 });
    await (
      await feld("textbox", /^Ablaufdatum|^Expiration/)
    ).pressSequentially("1234", { delay: 50 });
    await (
      await feld("textbox", /^Sicherheitscode$|^Security code$|^CVC$/)
    ).pressSequentially("123", { delay: 50 });
    const inhaber = await feld(
      "textbox",
      /Karteninhaber|Name on card/i,
      3000,
    ).catch(() => null);
    if (inhaber) await inhaber.fill("Test Kauf");
    await page.screenshot({
      path: "test-results/live-bestellung-vor-zahlung.png",
      fullPage: true,
    });
    await (await feld("button", /^Bezahlen$|^Pay$/i)).click();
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
