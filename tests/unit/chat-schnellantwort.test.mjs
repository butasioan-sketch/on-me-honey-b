// Schnellantwort ohne KI: beantwortet aus dem echten Shop-Wissen, gibt keine KI-Anweisungen aus.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lader } from "./laden.mjs";
const laden = lader();

test("Preis, Versand und Rückgabe kommen aus dem Wissen", async () => {
  const { chatWissen } = await laden("lib/chat-wissen.ts");
  const { schnellantwort } = await laden("lib/chat-schnellantwort.ts");
  const w = chatWissen();
  const preis = schnellantwort("Was kostet das T-Shirt?", w).join("\n");
  assert.match(preis, /44,99 €/);
  const versand = schnellantwort("Wie lange dauert der Versand?", w).join("\n");
  assert.match(versand, /Werktage|Versand/);
  const zurueck = schnellantwort("Kann ich das zurückgeben?", w).join("\n");
  assert.match(zurueck, /Widerruf|312g/);
  for (const z of [preis, versand, zurueck])
    assert.doesNotMatch(z, /im Chat|zusagen/i);
  assert.deepEqual(schnellantwort("hi", w), []);
});
