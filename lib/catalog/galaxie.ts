// Daten für die Produkt-Galaxie (29.11.2026): je Kategorie ein Ring mit ihren Produkten.
// Quelle: Katalog (PRODUCTS_133), Sortiment (Preis, Farben, Ansichten), Laufzeitprodukte (kaufbar).
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { CATEGORIES } from "@/lib/categories";
import { SORTIMENT } from "@/lib/catalog/sortiment";
import { getProduct } from "@/lib/products";

export interface GalaxieProdukt {
  sku: string;
  name: string;
  /** Verkaufspreis brutto in Euro */
  preis: number;
  farben: ("weiss" | "schwarz")[];
  /** Rundes Medaillon für den Ring (erste vorhandene Farbe) */
  medaillon: string;
  /** Link zur Produktseite (Live-Produkte über ihre Shop-ID) */
  href: string;
  /** Sofort bestellbar (sonst „Bald verfügbar“) */
  kaufbar: boolean;
}

export interface GalaxieRing {
  id: string;
  slug: string;
  name: string;
  anzahl: number;
  produkte: GalaxieProdukt[];
}

export function galaxieRinge(): GalaxieRing[] {
  return CATEGORIES.map((kat) => {
    const produkte: GalaxieProdukt[] = PRODUCTS_133.filter(
      (p) => p.category === kat.id && SORTIMENT[p.sku]?.ansichten.length,
    ).map((p) => {
      const e = SORTIMENT[p.sku];
      const shopId = p.id || p.sku;
      return {
        sku: p.sku,
        name: p.name.de,
        preis: e.vk,
        farben: e.farben,
        medaillon: `/products/${p.sku}/medaillon-${e.ansichten[0]}.webp`,
        href: `/product/${shopId}`,
        kaufbar: !!getProduct(shopId),
      };
    });
    return {
      id: kat.id,
      slug: kat.slug,
      name: kat.name,
      anzahl: kat.count,
      produkte,
    };
  }).filter((r) => r.produkte.length > 0);
}
