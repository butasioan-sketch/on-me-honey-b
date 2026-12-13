// Unit-Tests Produkt-Schalter (leichtgewichtig, ohne DB/Build/Browser):
//   node --test tests/unit/
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { lader, ROOT } from "./laden.mjs";

const OHNE_DB = () => {
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
};

/** console.warn mitschneiden */
function warnungen() {
  const liste = [];
  const original = console.warn;
  console.warn = (...args) => liste.push(args.join(" "));
  return { liste, zurueck: () => (console.warn = original) };
}

describe("ausgeschalteteSkus", () => {
  let w;
  const env = { ...process.env };
  beforeEach(() => {
    w = warnungen();
  });
  afterEach(() => {
    w.zurueck();
    process.env = { ...env };
  });

  test("ohne DB: leere Menge (alles an) und Warnung, kein Absturz", async () => {
    OHNE_DB();
    const { ausgeschalteteSkus } = await lader()("lib/produkt-schalter.ts");
    const aus = await ausgeschalteteSkus();
    assert.ok(aus instanceof Set);
    assert.equal(aus.size, 0);
    assert.ok(w.liste.some((m) => m.includes("Keine Datenbank")));
  });

  test("DB/Cache-Fehler: leere Menge und Warnung, kein Absturz", async () => {
    OHNE_DB();
    // Ungültige URL ohne Netz: außerhalb von Next wirft unstable_cache (kein IncrementalCache);
    // der Fehler muss abgefangen werden. Es wird keine Verbindung aufgebaut.
    process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:9/keine";
    const { ausgeschalteteSkus } = await lader()("lib/produkt-schalter.ts");
    const aus = await ausgeschalteteSkus();
    assert.equal(aus.size, 0);
    assert.ok(w.liste.some((m) => m.includes("nicht lesbar")));
  });

  test("sicherLaden: Fehler → leer; unbekannte SKUs fallen weg", async () => {
    const { sicherLaden } = await lader()("lib/produkt-schalter-regeln.ts");
    const meldungen = [];
    const leer = await sicherLaden(
      async () => {
        throw new Error('relation "produkt_schalter" does not exist');
      },
      (m) => meldungen.push(m),
    );
    assert.equal(leer.size, 0);
    assert.equal(meldungen.length, 1);

    const gefiltert = await sicherLaden(
      async () => ["003", "999", "abc", "001"],
      () => {},
    );
    assert.deepEqual([...gefiltert].sort(), ["001", "003"]);
  });

  test("setzeSchalter: unbekannte SKU und fehlende DB werfen (kein falscher Erfolg)", async () => {
    OHNE_DB();
    const { setzeSchalter } = await lader()("lib/produkt-schalter.ts");
    await assert.rejects(() => setzeSchalter("999", false), /Unbekannte SKU/);
    await assert.rejects(() => setzeSchalter("1", false), /Unbekannte SKU/);
    await assert.rejects(() => setzeSchalter("003", false), /Keine Datenbank/);
  });
});

describe("Regeln: Release-Gate hat Vorrang", () => {
  test("Schalter 'ein' macht nichts kaufbar, was das Gate sperrt", async () => {
    const { istKaufbar } = await lader()("lib/produkt-schalter-regeln.ts");
    const { getProduct } = await lader()("lib/products.ts");
    const leer = new Set();
    assert.equal(getProduct("003"), undefined, "003 ist laut Gate gesperrt");
    assert.equal(istKaufbar("003", leer), false);
    assert.equal(istKaufbar("1", leer), true);
    assert.equal(istKaufbar("2", leer), true);
  });

  test("Schalter 'aus' sperrt auch Live-Produkte (Shop-ID 1/2 → SKU 001/015)", async () => {
    const { istKaufbar, skuFuerShopId, ersterAusgeschalteterArtikel } =
      await lader()("lib/produkt-schalter-regeln.ts");
    assert.equal(skuFuerShopId("1"), "001");
    assert.equal(skuFuerShopId("2"), "015");
    assert.equal(skuFuerShopId("003"), "003");
    assert.equal(istKaufbar("1", new Set(["001"])), false);
    assert.equal(istKaufbar("2", new Set(["001"])), true);
    const items = [{ productId: "2" }, { productId: "1" }];
    assert.equal(
      ersterAusgeschalteterArtikel(items, new Set(["001"]))?.productId,
      "1",
    );
    assert.equal(ersterAusgeschalteterArtikel(items, new Set()), undefined);
  });
});

describe("Checkout (app/api/payments/create-checkout)", () => {
  const env = { ...process.env };
  let ip = 0;
  afterEach(() => {
    process.env = { ...env };
    globalThis.__testAusgeschaltet = undefined;
  });

  async function checkout(items) {
    OHNE_DB();
    const laden = lader({
      "@/lib/produkt-schalter": path.join(
        ROOT,
        "tests/unit/fakes/produkt-schalter.mjs",
      ),
    });
    const { POST } = await laden("app/api/payments/create-checkout/route.ts");
    ip += 1; // eigenes Rate-Limit je Aufruf
    const req = new Request("http://localhost/api/payments/create-checkout", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `10.0.0.${ip}`,
      },
      body: JSON.stringify({ paymentMethod: "card", items }),
    });
    const res = await POST(req);
    return { status: res.status, body: await res.json() };
  }

  const artikel = (productId) => ({
    productId,
    name: "Test",
    size: "M",
    quantity: 1,
    designId: "design-test",
  });

  test("lehnt ausgeschaltetes Live-Produkt mit 400 und verständlicher Meldung ab", async () => {
    globalThis.__testAusgeschaltet = ["001"];
    const { status, body } = await checkout([artikel("1")]);
    assert.equal(status, 400);
    assert.equal(body.ok, false);
    assert.equal(body.code, "produkt_ausgeschaltet");
    assert.match(body.error, /derzeit nicht verfügbar/);
  });

  test("eingeschaltetes Produkt passiert den Schalter (scheitert erst an fehlender DB)", async () => {
    globalThis.__testAusgeschaltet = ["015"];
    const { status, body } = await checkout([artikel("1")]);
    assert.notEqual(body.code, "produkt_ausgeschaltet");
    assert.equal(status, 500);
  });

  test("Release-Gate hat Vorrang: gesperrte SKU bleibt gesperrt, auch wenn eingeschaltet", async () => {
    globalThis.__testAusgeschaltet = [];
    const { status, body } = await checkout([artikel("003")]);
    assert.equal(status, 400);
    assert.equal(body.status, "bald_verfuegbar");
  });
});
