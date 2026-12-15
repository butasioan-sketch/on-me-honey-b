import type { Metadata } from "next";
import SiteHeader from "@/app/components/SiteHeader";
import ProduktGalaxie from "@/app/components/galaxie/ProduktGalaxie";
import { galaxieRinge } from "@/lib/catalog/galaxie";
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { getAllProducts } from "@/lib/products";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";
import { istAusgeschaltet } from "@/lib/produkt-schalter-regeln";

// ISR: Produkt-Schalter (Tag "produkt-schalter") lässt die Seite beim Umschalten verfallen.
export const revalidate = 60;

/** Zahlen ohne per Admin ausgeschaltete Produkte */
async function zahlen() {
  const aus = await ausgeschalteteSkus();
  const sichtbar = PRODUCTS_133.filter((p) => !aus.has(p.sku));
  return {
    aus,
    ANZAHL: sichtbar.length,
    KAUFBAR: getAllProducts().filter((p) => !istAusgeschaltet(p.id, aus))
      .length,
    KATEGORIEN: new Set(sichtbar.map((p) => p.category)).size,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const { ANZAHL, KAUFBAR, KATEGORIEN } = await zahlen();
  return {
    alternates: { canonical: "/categories" },
    title: "Alle Produkte - ON ME HONEY B",
    description: `${ANZAHL} individuell bedruckbare Produkte in ${KATEGORIEN} Kategorien – von Bekleidung bis Tassen. ${KAUFBAR} sofort verfügbar.`,
    openGraph: {
      title: "Alle Produkte - ON ME HONEY B",
      description: `${ANZAHL} individuell bedruckbare Produkte in ${KATEGORIEN} Kategorien`,
      type: "website",
      url: "/categories",
      images: [{ url: "/og.png", width: 1200, height: 630 }],
    },
  };
}

export default async function CategoriesPage() {
  const { aus, ANZAHL, KAUFBAR, KATEGORIEN } = await zahlen();
  const ringe = galaxieRinge(aus);
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ProduktGalaxie
          ringe={ringe}
          cryptex
          fokus
          kicker="Alle Produkte · Wähle eine Kategorie"
          titel={`${ANZAHL} Produkte`}
          untertitel={`${KATEGORIEN} Kategorien im Cryptex – dreh die Scheiben und entdecke dein Lieblingsstück, gestaltet mit deinem eigenen Motiv.`}
        />
        <section className="galaxie-info">
          <h2>ON ME HONEY B — Dein Design, deine Wahl</h2>
          <p>
            Aktuell sind {KAUFBAR} Produkte sofort bestellbar. Alle anderen
            Artikel haben bereits Preis und Rohling und werden einzeln
            freigeschaltet, sobald der Testdruck in unserer Werkstatt geprüft
            ist.
          </p>
        </section>
      </main>
    </>
  );
}
