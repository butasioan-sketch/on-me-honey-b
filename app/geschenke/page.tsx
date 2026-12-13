import type { Metadata } from "next";
import SiteHeader from "@/app/components/SiteHeader";
import LiveProductGrid from "@/app/components/LiveProductGrid";
import { GiftsIntro, SeasonNav } from "@/app/components/CampaignContent";
import {
  CAMPAIGNS,
  campaignCopies,
  getGiftProducts,
} from "@/lib/catalog/campaigns";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";

// ISR: Produkt-Schalter (Tag "produkt-schalter") lässt die Seite beim Umschalten verfallen.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Geschenke — ON ME HONEY B",
  description:
    "Persönliche Geschenke mit eigenem Motiv. Maßgefertigt nach deiner Bestellung.",
  alternates: { canonical: "/geschenke" },
};

export default async function GeschenkePage() {
  const aus = await ausgeschalteteSkus();
  const geschenke = getGiftProducts().filter((p) => !aus.has(p.sku));
  const seasons = Object.values(CAMPAIGNS).map((c) => ({
    slug: c.slug,
    icon: c.icon,
    copy: campaignCopies(c),
  }));

  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0a", color: "#fff" }}>
      <SiteHeader />
      <main
        id="main-content"
        style={{ maxWidth: "1200px", margin: "0 auto", padding: "3rem 1rem" }}
      >
        <GiftsIntro />
        <LiveProductGrid products={geschenke} />
        <SeasonNav seasons={seasons} />
      </main>
    </div>
  );
}
