/**
 * Produkt-Schalter: reine Regeln ohne Datenbank (auch im Client nutzbar).
 * Der Schalter kann ein Produkt nur zusätzlich AUSblenden. Kaufbar bleibt allein, was
 * getProduct() liefert (Live-Produkte 1/2 oder Sortiment-SKU mit Freigabe aus
 * lib/catalog/freigaben.ts). Ein eingeschalteter Schalter macht nie etwas kaufbar.
 * Datenbank und Cache: lib/produkt-schalter.ts.
 */
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { getProduct } from "@/lib/products";

/** Alle schaltbaren SKUs (001–133, Lücken = entfernte Produkte). */
export const BEKANNTE_SKUS: ReadonlySet<string> = new Set(
  PRODUCTS_133.map((p) => p.sku),
);

export function istBekannteSku(sku: unknown): sku is string {
  return (
    typeof sku === "string" && /^\d{3}$/.test(sku) && BEKANNTE_SKUS.has(sku)
  );
}

/** Shop-ID → SKU. Live-Produkte laufen unter 1/2 (SKU 001/015), Sortiment unter der SKU selbst. */
export function skuFuerShopId(id: string): string {
  const live = PRODUCTS_133.find((p) => p.id && p.id === id);
  return live ? live.sku : id;
}

/** Ausgeschaltet per Admin-Schalter (Shop-ID oder SKU). */
export function istAusgeschaltet(
  idOderSku: string,
  aus: ReadonlySet<string>,
): boolean {
  return aus.has(skuFuerShopId(idOderSku));
}

/** Kaufbar = Release-Gate (getProduct) UND nicht ausgeschaltet. Das Gate hat Vorrang. */
export function istKaufbar(id: string, aus: ReadonlySet<string>): boolean {
  return !!getProduct(id) && !istAusgeschaltet(id, aus);
}

/** Erster Warenkorb-Artikel, dessen Produkt ausgeschaltet ist (für den Checkout). */
export function ersterAusgeschalteterArtikel<T extends { productId?: string }>(
  items: readonly T[],
  aus: ReadonlySet<string>,
): T | undefined {
  if (aus.size === 0) return undefined;
  return items.find((item) => istAusgeschaltet(String(item.productId), aus));
}

/**
 * Lädt die ausgeschalteten SKUs ausfallsicher: Fehler (fehlende Tabelle, DB weg) ergeben
 * eine leere Menge – alles bleibt so sichtbar wie ohne Schalter. Unbekannte SKUs fallen weg.
 */
export async function sicherLaden(
  lade: () => Promise<readonly string[]>,
  warne: (meldung: string) => void,
): Promise<Set<string>> {
  try {
    const skus = await lade();
    return new Set(skus.filter((s) => istBekannteSku(s)));
  } catch (err) {
    warne(
      `Produkt-Schalter nicht lesbar, alle Produkte gelten als eingeschaltet: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return new Set();
  }
}
