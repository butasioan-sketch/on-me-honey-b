import { MetadataRoute } from "next";
import { CATEGORIES } from "@/lib/categories";
import { CATALOG } from "@/lib/catalog/families";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";
import { istKaufbar } from "@/lib/produkt-schalter-regeln";
import { CAMPAIGNS } from "@/lib/catalog/campaigns";
import { siteUrl } from "@/lib/site-url";

// Neu erzeugen, wenn ein Produkt-Schalter umgelegt wird (Tag "produkt-schalter") oder nach 60 s
export const revalidate = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const aus = await ausgeschalteteSkus();
  const paths = [
    "/",
    "/categories",
    ...CATEGORIES.map(({ id }) => `/categories/${id}`),
    ...Object.values(CATALOG)
      // nur kaufbare Seiten (Live-Shop-ID oder freigegebene Sortiment-SKU, nicht ausgeschaltet) –
      // Vorschauen und ausgeschaltete Produkte sind noindex
      .filter(({ shopId, sku }) => istKaufbar(shopId ?? sku, aus))
      .map(({ shopId, sku }) => `/product/${shopId ?? sku}`),
    "/geschenke",
    ...Object.keys(CAMPAIGNS).map((slug) => `/saison/${slug}`),
    "/faq",
    "/versand",
    "/so-gehts",
    "/grossbestellung",
    "/widerruf",
    "/impressum",
    "/datenschutz",
    "/agb",
  ];
  return paths.map((path) => ({ url: new URL(path, siteUrl).href }));
}
