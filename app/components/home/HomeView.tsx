import React from "react";
import { Locale } from "@/lib/i18n";
import ReviewsSection from "@/app/components/reviews/ReviewsSection";
import ProduktGalaxie from "@/app/components/galaxie/ProduktGalaxie";
import { galaxieRinge } from "@/lib/catalog/galaxie";
import { WALZE } from "@/lib/catalog/galaxie-texte";
import { getAllCategories, getTotalProductCount } from "@/lib/categories";

export default function HomeView({
  locale,
  aus = [],
}: {
  locale: Locale;
  /** Per Admin ausgeschaltete SKUs (lib/produkt-schalter.ts), von app/page.tsx geladen */
  aus?: string[];
}) {
  const categories = getAllCategories();
  const totalProducts = getTotalProductCount() - aus.length;

  return (
    <>
      {/* Produkt-Galaxie (29.11.2026) ersetzt Neue-Produkte-Vorschau und Kategorie-Kacheln */}
      <ProduktGalaxie
        ringe={galaxieRinge(new Set(aus), locale)}
        sprache={locale}
        ebene="h1"
        cryptex
        fokus
        kicker={WALZE[locale].kicker}
        titel={WALZE[locale].titel(totalProducts)}
        untertitel={WALZE[locale].untertitel(categories.length)}
      />

      <ReviewsSection locale={locale} compact />
    </>
  );
}
