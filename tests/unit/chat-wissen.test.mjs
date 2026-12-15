// Unit-Tests Concierge-Wissen und Link-Zerlegung (ohne Build/Browser/API):
//   node --test tests/unit/
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { lader } from "./laden.mjs";

const laden = lader();

describe("chatWissen", () => {
  test("enthält T-Shirt-Preis, § 19 UStG und Versand aus lib/shipping.ts", async () => {
    const { chatWissen } = await laden("lib/chat-wissen.ts");
    const { SHIPPING_OPTIONS } = await laden("lib/shipping.ts");
    const t = chatWissen();
    assert.match(t, /^- 001 AirFit Pro .*\| 44,99 € \| KAUFBAR \|/m);
    assert.ok(t.includes("§ 19 UStG"));
    assert.ok(t.includes("§ 312g Abs. 2 Nr. 1 BGB"));
    assert.ok(t.includes("Ab 21 Stück"));
    for (const o of SHIPPING_OPTIONS) {
      assert.ok(
        t.includes(
          `${o.carrier}: ${o.price.DE.toFixed(2).replace(".", ",")} €`,
        ),
      );
    }
  });

  test("Kaufbarkeit folgt lib/products.ts (getProduct), nicht kaufbare sind „bald“", async () => {
    const { chatWissen } = await laden("lib/chat-wissen.ts");
    const { getProduct } = await laden("lib/products.ts");
    const { SORTIMENT } = await laden("lib/catalog/sortiment.ts");
    const t = chatWissen();
    // 002 Damen-T-Shirt ist (Stand Test) nicht freigegeben
    assert.equal(getProduct("002"), undefined);
    assert.match(t, /^- 002 [^|]+\| 33,90 € \| bald \|/m);
    // Jede Sortimentszeile trägt genau den Status, den der Shop kennt
    for (const zeile of t.split("\n").filter((l) => /^- \d{3} /.test(l))) {
      const sku = zeile.slice(2, 5);
      const shopId = sku === "001" ? "1" : sku === "015" ? "2" : sku;
      const kaufbar = !!getProduct(shopId);
      assert.ok(zeile.includes(kaufbar ? "| KAUFBAR |" : "| bald |"), zeile);
      assert.ok(SORTIMENT[sku], `SKU ${sku} fehlt im Sortiment`);
    }
  });

  test("ausgeschaltete SKUs fehlen, Ergebnis ist deterministisch", async () => {
    const { chatWissen, baueChatWissen } = await laden("lib/chat-wissen.ts");
    assert.equal(baueChatWissen(), baueChatWissen());
    const ohne = chatWissen(new Set(["002"]));
    assert.doesNotMatch(ohne, /^- 002 /m);
  });
});

describe("teileChatText", () => {
  test("macht nur bekannte relative Shop-Pfade zu Links", async () => {
    const { teileChatText } = await laden("lib/chat-links.ts");
    const s = teileChatText(
      "Siehe /product/001, /categories/A und [AGB](/agb). Nicht: https://x.de/agb, /admin, javascript:alert(1)",
    );
    const links = s.filter((x) => x.art === "link");
    assert.deepEqual(
      links.map((l) => [l.href, l.text]),
      [
        ["/product/001", "/product/001"],
        ["/categories/A", "/categories/A"],
        ["/agb", "AGB"],
      ],
    );
    assert.equal(
      s.map((x) => x.text).join(""),
      "Siehe /product/001, /categories/A und AGB. Nicht: https://x.de/agb, /admin, javascript:alert(1)",
    );
  });

  test("Markdown-Link auf fremde Ziele bleibt Text", async () => {
    const { teileChatText } = await laden("lib/chat-links.ts");
    const s = teileChatText(
      "[klick](javascript:alert(1)) [x](https://evil.example/product/1)",
    );
    assert.ok(s.every((x) => x.art === "text"));
  });
});
