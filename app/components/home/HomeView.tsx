import React from "react";
import { Locale, getTranslation } from "@/lib/i18n";
import TrustIcon from "@/app/components/TrustIcon";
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
  const t = getTranslation(locale);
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

      <section
        className="arena-rang"
        style={{
          padding: "3rem 2rem 3.5rem",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div className="trust-grid">
            {t.trust.map((item) => (
              <div
                key={item.key}
                className="plt-card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  gap: "1rem",
                  padding: "2rem 1.5rem",
                }}
              >
                <div
                  style={{
                    width: "64px",
                    height: "64px",
                    borderRadius: "50%",
                    background: "#141414",
                    border: "1px solid rgba(212,175,55,0.45)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <TrustIcon name={item.key} />
                </div>
                <div>
                  <p
                    style={{
                      color: "#fff",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      marginBottom: "0.3rem",
                    }}
                  >
                    {item.label}
                  </p>
                  <p
                    style={{
                      color: "#999",
                      fontSize: "0.8rem",
                      letterSpacing: "0.02em",
                    }}
                  >
                    {item.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
