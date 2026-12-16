import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteUrl } from "@/lib/site-url";
import {
  CATALOG,
  catalogFrontSrc,
  getProductById,
  type ProductRecord,
} from "@/lib/catalog/families";
import {
  getProduct,
  getProductName,
  getProductDescription,
  type Product,
} from "@/lib/products";
import { formatEuro } from "@/lib/format-price";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";
import { istAusgeschaltet } from "@/lib/produkt-schalter-regeln";

type Params = Promise<{ id: string }>;

export const dynamicParams = false;
// ISR: Produkt-Schalter (Tag "produkt-schalter") lässt die Seite beim Umschalten verfallen.
export const revalidate = 60;

export async function generateStaticParams() {
  const ids = new Set(Object.keys(CATALOG));
  for (const { shopId } of Object.values(CATALOG)) {
    if (shopId) ids.add(shopId);
  }
  return [...ids].map((id) => ({ id }));
}

async function resolveProduct(
  id: string,
): Promise<{ catalog: ProductRecord; shop?: Product; aus: boolean } | null> {
  const catalog = getProductById(id);
  if (!catalog) return null;
  // Per Admin ausgeschaltet: wie nicht kaufbar behandeln (kein Offer-Schema, noindex)
  const aus = istAusgeschaltet(catalog.sku, await ausgeschalteteSkus());
  // Kaufbar = aktives Laufzeitprodukt (Live-Shop-ID oder freigegebene Sortiment-SKU)
  const shop = aus ? undefined : getProduct(catalog.shopId ?? catalog.sku);
  return shop ? { catalog, shop, aus } : { catalog, aus };
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await resolveProduct(id);
  if (!resolved) return notFound();

  const { catalog, shop, aus } = resolved;
  const url = `/product/${shop?.id ?? catalog.shopId ?? catalog.sku}`;

  if (shop) {
    const name = getProductName(shop, "de");
    const desc = getProductDescription(shop, "de");
    const price = formatEuro(shop.price, "de");
    return {
      alternates: { canonical: url },
      title: `${name} — Dein Design | ON ME HONEY B`,
      description: `${name} (${price}) — ${desc}. Lade dein Motiv hoch und gestalte dein Statement-Piece.`,
      openGraph: {
        title: `${name} | ON ME HONEY B`,
        description: `${desc} Jetzt gestalten!`,
        type: "website",
        url,
      },
      // Teilen-Bild kommt aus opengraph-image.tsx (Waben-Vitrine); twitter ohne festes Bild
      twitter: { card: "summary_large_image" },
    };
  }

  return {
    alternates: { canonical: url },
    title: `${catalog.name} — ON ME HONEY B`,
    description: aus
      ? `${catalog.name} (SKU ${catalog.sku}) — derzeit nicht verfügbar bei ON ME HONEY B.`
      : `${catalog.name} (SKU ${catalog.sku}) — bald verfügbar bei ON ME HONEY B.`,
    // Noch nicht bestellbar: dünne Vorschauseite, nicht in der Sitemap → nicht indexieren,
    // Links aber verfolgen. Entfällt automatisch, sobald shop_live gesetzt ist.
    robots: { index: false, follow: true },
    openGraph: {
      title: `${catalog.name} | ON ME HONEY B`,
      description: aus ? "Derzeit nicht verfügbar." : "Bald verfügbar.",
      type: "website",
      url,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  const { id } = await params;
  const resolved = await resolveProduct(id);
  if (!resolved) return notFound();

  const { catalog, shop } = resolved;
  const productSchema = shop
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: getProductName(shop, "de"),
        description: `${getProductDescription(shop, "de")} Maßgefertigt auf Bestellung.`,
        brand: { "@type": "Brand", name: "ON ME HONEY B" },
        offers: {
          "@type": "Offer",
          price: String(shop.price),
          priceCurrency: "EUR",
          availability: "https://schema.org/InStock",
          url: `${siteUrl}/product/${shop.id}`,
          seller: { "@type": "Organization", name: "ON ME HONEY B" },
        },
        sku: catalog.sku,
        image: new URL(catalogFrontSrc(catalog.sku), siteUrl).href,
      }
    : null;

  return (
    <>
      {productSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
        />
      )}
      {children}
    </>
  );
}
