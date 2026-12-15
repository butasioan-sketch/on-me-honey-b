import type { Metadata } from "next";
import PaymentSuccessBanner from "@/app/components/PaymentSuccessBanner";
import SiteHeader from "@/app/components/SiteHeader";
import HomeView from "@/app/components/home/HomeView";
import HomeLocaleGate from "@/app/components/home/HomeLocaleGate";
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { getAllProducts } from "@/lib/products";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";
import { istAusgeschaltet } from "@/lib/produkt-schalter-regeln";

// ISR: Produkt-Schalter (Tag "produkt-schalter") lässt die Seite beim Umschalten sofort
// verfallen; spätestens nach 60 s wird sie neu erzeugt.
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const aus = await ausgeschalteteSkus();
  const ANZAHL = PRODUCTS_133.length - aus.size;
  const KAUFBAR = getAllProducts().filter(
    (p) => !istAusgeschaltet(p.id, aus),
  ).length;
  return {
    title: "ON ME HONEY B – Bedruckbare Premium-Sportbekleidung",
    description: `${ANZAHL} individuell bedruckbare Produkte - von Bekleidung bis Wohnaccessoires. ${KAUFBAR} Produkte sofort verfügbar, ${ANZAHL - KAUFBAR} in Vorbereitung. Premium AirFit Performance Fabric.`,
    alternates: { canonical: "/" },
    openGraph: {
      title: "ON ME HONEY B - Personalisierte Textilien",
      description: `${ANZAHL} individuell bedruckbare Produkte - Premium AirFit Performance Fabric`,
      type: "website",
      url: "/",
      images: ["/og.png"],
    },
  };
}

export default async function HomePage() {
  const aus = [...(await ausgeschalteteSkus())].sort();
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(1200px 600px at 50% -10%, rgba(226,0,26,0.10), transparent 60%), linear-gradient(180deg, #0c0c0d 0%, #0a0a0a 100%)",
        color: "#fff",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <PaymentSuccessBanner />

      <SiteHeader />

      <main id="main-content" tabIndex={-1}>
        <HomeLocaleGate aus={aus}>
          <HomeView locale="de" aus={aus} />
        </HomeLocaleGate>
      </main>
    </div>
  );
}
