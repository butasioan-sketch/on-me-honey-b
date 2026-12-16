import { expect, test } from "@playwright/test";
import {
  baueBestellbildMail,
  ladeBestellbild,
  type BestellbildDeps,
  type BestellungInfo,
  type DesignVorschau,
} from "../../lib/bestellbild";

// Bestellbild nach der Zahlung: Zugriffsprüfung (ohne Netz/DB, Abhängigkeiten gefälscht)
// und Karte im Browser (API-Antworten gemockt). Keine echte Zahlung, keine echte Mail.

// 1×1-PNG als gültige Data-URL
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const EIGENE = "cs_test_eigene_session";
const FREMDE = "cs_test_fremde_session";

const bestellungen: Record<string, BestellungInfo> = {
  [EIGENE]: {
    id: "OMHB-1-eigen",
    stripeSessionId: EIGENE,
    createdAt: "2026-12-16T10:00:00.000Z",
    items: [
      {
        name: "AirFit Pro",
        size: "M",
        quantity: 1,
        productId: "1",
        designId: "d-eigen",
      },
    ],
  },
  [FREMDE]: {
    id: "OMHB-2-fremd",
    stripeSessionId: FREMDE,
    createdAt: "2026-12-16T11:00:00.000Z",
    items: [
      {
        name: "AirFit Pro Shorts",
        size: "L",
        quantity: 2,
        productId: "2",
        designId: "d-fremd",
      },
    ],
  },
};
const designs: Record<string, DesignVorschau> = {
  "d-eigen": { id: "d-eigen", frontPreview: PNG, backPreview: PNG },
  "d-fremd": { id: "d-fremd", frontPreview: PNG, backPreview: PNG },
};

function deps(over: Partial<BestellbildDeps> = {}) {
  const abgefragt: string[][] = [];
  const d: BestellbildDeps = {
    holeSession: async (id) =>
      id in bestellungen || id === "cs_test_offen"
        ? {
            id,
            status: id === "cs_test_offen" ? "open" : "complete",
            payment_status: id === "cs_test_offen" ? "unpaid" : "paid",
            created: Math.floor(Date.parse("2026-12-16T09:59:00Z") / 1000),
          }
        : null,
    holeBestellung: async (sid) => bestellungen[sid] ?? null,
    holeVorschauen: async (ids) => {
      abgefragt.push(ids);
      return ids.map((i) => designs[i]).filter(Boolean);
    },
    jetzt: () => Date.parse("2026-12-16T12:00:00Z"),
    ...over,
  };
  return { d, abgefragt };
}

test.describe("Bestellbild – Zugriffsprüfung", () => {
  test("eigene Bestellung: Bestellnummer und beide Ansichten @smoke", async () => {
    const { d, abgefragt } = deps();
    const r = await ladeBestellbild(EIGENE, d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bild.orderId).toBe("OMHB-1-eigen");
    expect(r.bild.items[0]).toMatchObject({
      name: "AirFit Pro",
      size: "M",
      front: PNG,
      back: PNG,
    });
    // Nur das Design DIESER Bestellung wird gelesen
    expect(abgefragt).toEqual([["d-eigen"]]);
    // Keine Preise/Kundendaten in der Antwort
    expect(JSON.stringify(r.bild)).not.toMatch(/price|email|address/i);
  });

  test("erfundene Session-ID wird abgelehnt, keine Bilder gelesen @smoke", async () => {
    const { d, abgefragt } = deps();
    const r = await ladeBestellbild("cs_test_geraten123", d);
    expect(r).toEqual({ ok: false, status: 404, fehler: "not_found" });
    expect(abgefragt).toEqual([]);
  });

  test("Design-/Bestell-ID statt Session-ID wird abgelehnt @smoke", async () => {
    const { d } = deps();
    for (const id of ["d-fremd", "OMHB-2-fremd", "", "cs_test_x' OR 1=1"]) {
      expect(await ladeBestellbild(id, d)).toMatchObject({
        ok: false,
        status: 400,
      });
    }
  });

  test("Stripe meldet andere Session: fremde Bestellung wird nicht geliefert @smoke", async () => {
    const { d, abgefragt } = deps({
      holeSession: async () => ({
        id: FREMDE,
        status: "complete",
        payment_status: "paid",
        created: Math.floor(Date.parse("2026-12-16T09:59:00Z") / 1000),
      }),
    });
    expect(await ladeBestellbild(EIGENE, d)).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(abgefragt).toEqual([]);
  });

  test("Bestellung gehört zu anderer Session: abgelehnt @smoke", async () => {
    const { d, abgefragt } = deps({
      holeBestellung: async () => bestellungen[FREMDE],
    });
    expect(await ladeBestellbild(EIGENE, d)).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(abgefragt).toEqual([]);
  });

  test("unbezahlte oder zu alte Session: abgelehnt @smoke", async () => {
    const { d } = deps();
    expect(await ladeBestellbild("cs_test_offen", d)).toMatchObject({
      ok: false,
      status: 403,
      fehler: "not_paid",
    });
    const alt = deps({ jetzt: () => Date.parse("2027-02-01T00:00:00Z") });
    expect(await ladeBestellbild(EIGENE, alt.d)).toMatchObject({
      ok: false,
      status: 403,
      fehler: "expired",
    });
  });

  test("gelöschte Bilddaten (NULL) und unsichere URLs werden zu Ersatzanzeige @smoke", async () => {
    const { d } = deps({
      holeVorschauen: async () => [
        {
          id: "d-eigen",
          frontPreview: null,
          backPreview: "data:image/svg+xml;base64,PHN2Zz4=",
        },
      ],
    });
    const r = await ladeBestellbild(EIGENE, d);
    expect(r.ok && r.bild.items[0]).toMatchObject({ front: null, back: null });
  });

  test("API lehnt Abruf ohne gültige Session-ID ab @smoke", async ({
    request,
  }) => {
    for (const q of ["", "?id=d-eigen", "?session_id=OMHB-1-eigen"]) {
      const res = await request.get(`/api/payments/bestellbild${q}`);
      expect(res.status()).toBe(400);
    }
    // Unbekannte Session: ohne Stripe-Schlüssel (CI) 503, sonst 404 – nie 200
    const res = await request.get(
      "/api/payments/bestellbild?session_id=cs_test_geraten123",
    );
    expect([404, 502, 503]).toContain(res.status());
  });
});

test.describe("Bestellbild – Bestätigungs-Mail", () => {
  test("Ansichten als eingebettete Inline-Anhänge (CID) @smoke", () => {
    const m = baueBestellbildMail([designs["d-eigen"]], "en");
    expect(m.attachments.map((a) => a.content_id)).toEqual([
      "bestellbild-1-vorne",
      "bestellbild-1-hinten",
    ]);
    expect(m.attachments[0].content).not.toContain("data:");
    expect(m.html).toContain('src="cid:bestellbild-1-vorne"');
    expect(m.html).toContain("Your order picture");
    // Ohne Bilddaten kein leerer Block
    expect(
      baueBestellbildMail([{ id: "x", frontPreview: null, backPreview: null }]),
    ).toEqual({
      html: "",
      attachments: [],
    });
  });
});

test.describe("Bestellbild – Karte nach der Zahlung", () => {
  test("zeigt Bestellnummer, beide Ansichten und Ersatzanzeige @smoke", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("on_me_honey_b_locale", "de"),
    );
    await page.route("**/api/payments/checkout-status?*", (route) =>
      route.fulfill({ json: { paid: true, orderSaved: true, amount: 44.99 } }),
    );
    let angefragt = "";
    await page.route("**/api/payments/bestellbild?*", (route) => {
      angefragt =
        new URL(route.request().url()).searchParams.get("session_id") ?? "";
      return route.fulfill({
        json: {
          orderId: "OMHB-1-eigen",
          createdAt: "2026-12-16T10:00:00.000Z",
          items: [
            {
              name: "AirFit Pro",
              size: "M",
              quantity: 1,
              productId: "1",
              front: PNG,
              back: PNG,
            },
            {
              name: "AirFit Pro Shorts",
              size: "L",
              quantity: 2,
              productId: "2",
              front: null,
              back: null,
            },
          ],
        },
      });
    });
    await page.goto(`/?payment=success&session_id=${EIGENE}`);
    const karte = page.getByTestId("bestellbild");
    await expect(karte).toBeVisible({ timeout: 20000 });
    // Karte kann vor der Antwort sichtbar sein (Ladezustand): auf die Anfrage warten
    await expect.poll(() => angefragt, { timeout: 15000 }).toBe(EIGENE);
    await expect(karte.getByTestId("bestellbild-nummer")).toHaveText(
      "OMHB-1-eigen",
    );
    await expect(
      karte.getByRole("heading", { name: "AirFit Pro", exact: true }),
    ).toBeVisible();
    await expect(karte.getByText("Größe M · Menge 1")).toBeVisible();
    await expect(karte.getByText("16. Dezember 2026")).toBeVisible();
    const erste = karte.getByTestId("bestellbild-position").first();
    await expect(erste.getByRole("img", { name: "Vorne" })).toBeVisible();
    await expect(erste.getByRole("img", { name: "Hinten" })).toBeVisible();
    await expect(karte.getByTestId("bestellbild-ersatz")).toHaveCount(2);
    await expect(
      karte.getByRole("button", { name: /Bestellbild speichern/ }),
    ).toBeVisible();
    // Keine Preise auf der Karte
    await expect(karte).not.toContainText("€");
  });

  test("Bestellbild speichern lädt ein PNG herunter @smoke", async ({
    page,
    isMobile,
  }) => {
    // Auf Touch-Geräten geht es über das Teilen-Menü, das headless nicht bedienbar ist
    test.skip(isMobile, "Desktop-Download");
    await page.route("**/api/payments/checkout-status?*", (route) =>
      route.fulfill({ json: { paid: true, orderSaved: true, amount: 44.99 } }),
    );
    await page.route("**/api/payments/bestellbild?*", (route) =>
      route.fulfill({
        json: {
          orderId: "OMHB-1-eigen",
          createdAt: "2026-12-16T10:00:00.000Z",
          items: [
            {
              name: "AirFit Pro",
              size: "M",
              quantity: 1,
              productId: "1",
              front: PNG,
              back: null,
            },
          ],
        },
      }),
    );
    await page.goto(`/?payment=success&session_id=${EIGENE}`);
    const knopf = page.getByRole("button", { name: /Bestellbild speichern/ });
    await expect(knopf).toBeVisible({ timeout: 20000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      knopf.click(),
    ]);
    expect(download.suggestedFilename()).toBe("bestellbild-OMHB-1-eigen.png");
  });

  test("abgelehnter Abruf zeigt Hinweis statt Bildern @smoke", async ({
    page,
  }) => {
    await page.route("**/api/payments/checkout-status?*", (route) =>
      route.fulfill({ json: { paid: true, orderSaved: true, amount: 44.99 } }),
    );
    await page.route("**/api/payments/bestellbild?*", (route) =>
      route.fulfill({ status: 404, json: { error: "not_found" } }),
    );
    await page.goto(`/?payment=success&session_id=${FREMDE}`);
    const karte = page.getByTestId("bestellbild");
    await expect(karte.getByText(/gerade nicht verfügbar/)).toBeVisible({
      timeout: 20000,
    });
    await expect(karte.getByTestId("bestellbild-ansicht")).toHaveCount(0);
  });
});
