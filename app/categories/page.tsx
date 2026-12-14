import type { Metadata } from "next";
import SiteHeader from "@/app/components/SiteHeader";
import ProduktGalaxie from "@/app/components/galaxie/ProduktGalaxie";
import { galaxieRinge } from "@/lib/catalog/galaxie";
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { getAllProducts } from "@/lib/products";

const ANZAHL = PRODUCTS_133.length;
const KAUFBAR = getAllProducts().length;
const KATEGORIEN = new Set(PRODUCTS_133.map((p) => p.category)).size;

export const metadata: Metadata = {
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

export default function CategoriesPage() {
  const ringe = galaxieRinge();
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ProduktGalaxie
          ringe={ringe}
          kicker="Entdecke unsere Produkt-Galaxie"
          titel={`${ANZAHL} Produkte`}
          untertitel={`${KATEGORIEN} Kategorien, eine Galaxie: Dreh die Bahnen und entdecke dein Lieblingsstück – gestaltet mit deinem eigenen Motiv.`}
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
