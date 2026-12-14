// Fake für lib/produkt-schalter.ts im Checkout-Test: Menge über globalThis steuerbar, keine DB.
export const SCHALTER_TAG = "produkt-schalter";
export async function ausgeschalteteSkus() {
  return new Set(globalThis.__testAusgeschaltet ?? []);
}
