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
      <style>{`
        .hero-product-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 2rem;
          align-items: center;
        }
        @media (min-width: 900px) {
          .hero-product-grid {
            grid-template-columns: 1fr 1fr;
            gap: 3rem;
          }
          .hero-product-info { text-align: left; }
        }
        @media (max-width: 899px) {
          .hero-product-info { text-align: center; }
          .hero-product-viewer { max-width: 360px; margin: 0 auto; }
        }
        .btn-primary:hover { background: #F4D03F !important; transform: translateY(-2px); }
        .btn-primary { transition: background 0.2s, transform 0.2s; }
        .hero-product-card:hover { border-color: rgba(226,0,26,0.35) !important; }
        .hero-product-card { transition: border-color 0.2s ease; }
        .trust-grid, .outdoor-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem; }
        @media (max-width: 480px) {
          .trust-grid { grid-template-columns: 1fr; }
        }
        @media (min-width: 768px) {
          .trust-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .outdoor-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .site-header { padding: 0.85rem 1rem !important; }
          .site-header nav { gap: 0.75rem !important; }
          .hero-badge { letter-spacing: 0.08em !important; font-size: 0.68rem !important; }
          .outdoor-sub { padding: 0 0.5rem; }
        }
      `}</style>

      <SiteHeader />

      <span id="main-content" tabIndex={-1} />

      <HomeLocaleGate aus={aus}>
        <HomeView locale="de" aus={aus} />
      </HomeLocaleGate>
    </div>
  );
}
