import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CATEGORIES } from "@/lib/categories";
import Link from "next/link";
import Image from "next/image";
import { getProductsByCategory, type Category } from "@/lib/products-all-133";
import SiteHeader from "@/app/components/SiteHeader";
import ProduktGalaxie from "@/app/components/galaxie/ProduktGalaxie";
import { galaxieRinge } from "@/lib/catalog/galaxie";
import { catalogFrontSrc } from "@/lib/catalog/families";
import { CATEGORY_COPY } from "@/lib/catalog/category-copy";
import { getSortiment } from "@/lib/catalog/sortiment";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";
import { istKaufbar } from "@/lib/produkt-schalter-regeln";
import { formatEuro } from "@/lib/format-price";
import { ansichtSrc } from "@/app/components/ProduktAnsicht";
import type { Product133 } from "@/lib/products-all-133";

/** Kaufbar = aktives Laufzeitprodukt (Live-Shop-ID oder freigegebene Sortiment-SKU)
 *  und nicht per Admin-Schalter ausgeschaltet. */
function kaufbar(p: Product133, aus: ReadonlySet<string>): boolean {
  return istKaufbar(p.id || p.sku, aus);
}
/** Verkaufspreis: Sortiment (29.11.2026), sonst Registerpreis. */
function preis(p: Product133): number {
  return getSortiment(p.sku)?.vk ?? p.price;
}

const CATEGORY_INFO = {
  A: { name: "Bekleidung und Mode", icon: "👕" },
  B: { name: "Taschen und Accessoires", icon: "👜" },
  C: { name: "Wohnen und Dekoration", icon: "🏠" },
  D: { name: "Geschenkartikel, Büro und Technik", icon: "🎁" },
  E: { name: "Tassen, Becher und Trinkgefäße", icon: "☕" },
  F: { name: "Kappen und Kopfbedeckungen", icon: "🧢" },
  G: { name: "Teller und Keramikartikel", icon: "🍽️" },
  H: { name: "Stifte und Schreibgeräte", icon: "✒️" },
  I: { name: "Schuhe", icon: "👟" },
} as const;

const STATUS_BADGES = {
  shop_live: { label: "", color: "" },
  anker: { label: "Bald verfügbar", color: "bg-blue-100 text-blue-800" },
  pilot: { label: "In Entwicklung", color: "bg-purple-100 text-purple-800" },
  offen: { label: "In Planung", color: "bg-gray-100 text-gray-800" },
  pruefen: { label: "Wird geprüft", color: "bg-yellow-100 text-yellow-800" },
} as const;

/** Nur vorhandene Kategorien mit Produkten werden erzeugt; alles andere ist ein echter 404
 *  (wie bei /product/[id]). Nötig, weil app/loading.tsx dynamische Seiten streamt und ein
 *  notFound() während des Renderns sonst mit Status 200 ausgeliefert würde. */
export const dynamicParams = false;
// ISR: Produkt-Schalter (Tag "produkt-schalter") lässt die Seite beim Umschalten verfallen.
export const revalidate = 60;

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const categoryUpper = category.toUpperCase() as Category;

  // Unbekannte oder leere Kategorie (z. B. Schuhe seit 29.11.2026): echter 404-Status.
  // notFound() muss schon hier greifen – in der Seite selbst ist der Status bereits gesendet.
  if (
    !CATEGORY_INFO[categoryUpper] ||
    getProductsByCategory(categoryUpper).length === 0
  ) {
    notFound();
  }

  const info = CATEGORY_INFO[categoryUpper];
  const url = `/categories/${categoryUpper}`;

  return {
    alternates: { canonical: url },
    title: `${info.name} - ON ME HONEY B`,
    description: CATEGORY_COPY[categoryUpper].description,
    openGraph: {
      title: `${info.name} - ON ME HONEY B`,
      description: CATEGORY_COPY[categoryUpper].description,
      url,
      type: "website",
      images: [{ url: "/og.png", width: 1200, height: 630 }],
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;

  if (!["A", "B", "C", "D", "E", "F", "G", "H", "I"].includes(category)) {
    notFound();
  }

  const categoryKey = category as Category;
  const alle = getProductsByCategory(categoryKey);
  // Kategorie ohne Produkte (z. B. Schuhe seit 29.11.2026) gibt es nicht mehr
  if (alle.length === 0) notFound();
  // Per Admin ausgeschaltete Produkte erscheinen nicht (Seite bleibt, ggf. leer)
  const aus = await ausgeschalteteSkus();
  const products = alle.filter((p) => !aus.has(p.sku));
  const info = CATEGORY_INFO[categoryKey];
  const copy = CATEGORY_COPY[categoryKey];
  const ringe = galaxieRinge(aus);
  const ring = ringe.find((r) => r.id === categoryKey);
  // nur Farben nennen, die es in dieser Kategorie wirklich gibt
  const hatSchwarz = !!ring?.produkte.some((p) => p.farben.includes("schwarz"));
  const farbText = hatSchwarz ? "Weiß und Schwarz" : "Weiß";

  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ProduktGalaxie
          ringe={ringe}
          startRing={Math.max(
            0,
            ringe.findIndex((r) => r.id === categoryKey),
          )}
          cryptex
          fokus
          kicker="Kategorie"
          titel={ring?.name ?? info.name}
          untertitel={`${products.length} ${products.length === 1 ? "Produkt" : "Produkte"} in ${farbText}. Dreh die Scheibe und entdecke dein Lieblingsstück.`}
        />
        <div
          style={{ padding: "3rem 2rem", maxWidth: "1400px", margin: "0 auto" }}
        >
          <div
            style={{
              maxWidth: "68ch",
              color: "var(--plt-text-secondary)",
              lineHeight: 1.7,
              display: "grid",
              gap: "0.75rem",
              marginBottom: "3rem",
            }}
          >
            {copy.paragraphs.map((text) => (
              <p key={text.slice(0, 40)}>{text}</p>
            ))}
          </div>

          {/* Product Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "1.5rem",
            }}
          >
            {products.map((product, index) => (
              <div
                key={product.sku}
                className="plt-card"
                style={{
                  overflow: "hidden",
                  transition: "all 0.3s ease",
                  cursor: kaufbar(product, aus) ? "pointer" : "default",
                }}
              >
                {/* Product Image */}
                <div
                  className="category-card-photo"
                  style={{
                    aspectRatio: "1",
                    background: "var(--plt-surface-raised)",
                    position: "relative",
                    overflow: "hidden",
                  }}
                >
                  <Image
                    // KI-Beispielansicht, sonst 3D-Rendering
                    src={
                      ansichtSrc(product.sku) ?? catalogFrontSrc(product.sku)
                    }
                    alt={product.name.de}
                    width={400}
                    height={400}
                    priority={index < 2}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                  {!kaufbar(product, aus) && (
                    <div
                      className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-semibold ${STATUS_BADGES[product.status].color}`}
                    >
                      {STATUS_BADGES[product.status].label}
                    </div>
                  )}
                </div>

                {/* Product Info */}
                <div style={{ padding: "1rem" }}>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--plt-text-muted)",
                      marginBottom: "0.25rem",
                    }}
                  >
                    SKU {product.sku}
                  </div>
                  <h2
                    style={{
                      fontWeight: "bold",
                      fontSize: "1.125rem",
                      marginBottom: "0.5rem",
                      color: "var(--plt-text)",
                    }}
                  >
                    {product.name.de}
                  </h2>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                    }}
                  >
                    {preis(product) > 0 && (
                      <div
                        data-testid="category-price"
                        style={{
                          fontSize: "1.5rem",
                          fontWeight: "bold",
                          color: "var(--plt-text)",
                        }}
                      >
                        {formatEuro(preis(product), "de")}
                      </div>
                    )}
                    {kaufbar(product, aus) ? (
                      <Link
                        href={`/product/${product.id || product.sku}`}
                        style={{
                          padding: "0.5rem 1rem",
                          background: "var(--plt-brand)",
                          color: "#000",
                          borderRadius: "8px",
                          fontSize: "0.875rem",
                          fontWeight: 600,
                          textDecoration: "none",
                          display: "inline-block",
                        }}
                      >
                        Gestalten
                      </Link>
                    ) : (
                      <Link
                        href={`/product/${product.sku}`}
                        style={{
                          padding: "0.5rem 1rem",
                          background: "var(--plt-surface-high)",
                          color: "var(--plt-text)",
                          borderRadius: "8px",
                          fontSize: "0.875rem",
                          fontWeight: 600,
                          textDecoration: "none",
                          border: "1px solid var(--plt-border-mid)",
                          display: "inline-block",
                        }}
                      >
                        Ansehen
                      </Link>
                    )}
                  </div>
                  <div
                    style={{
                      marginTop: "0.75rem",
                      paddingTop: "0.75rem",
                      borderTop: "1px solid var(--plt-border-mid)",
                      fontSize: "0.75rem",
                      color: "var(--plt-text-muted)",
                    }}
                  >
                    {product.blank.replace(
                      / \((offen|pilot|anker|pruefen|Kandidat)\)/g,
                      "",
                    ).length > 40
                      ? `${product.blank.replace(/ \((offen|pilot|anker|pruefen|Kandidat)\)/g, "").substring(0, 40)}...`
                      : product.blank.replace(
                          / \((offen|pilot|anker|pruefen|Kandidat)\)/g,
                          "",
                        )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
