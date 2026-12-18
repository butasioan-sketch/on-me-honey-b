"use client";

import Walze from "@/app/components/Walze";
import dynamic from "next/dynamic";
import { useState } from "react";
import ProduktAnsicht from "./ProduktAnsicht";
import SiteHeader from "./SiteHeader";
import { categoryForSku, type ProductRecord } from "@/lib/catalog/families";
import { PREVIEW_PROFILE_ID } from "@/lib/print-spec";
import { getSortiment } from "@/lib/catalog/sortiment";
import { formatEuro } from "@/lib/format-price";
import { modellPfad } from "@/lib/catalog/modell-pfad";

const FARBE: Record<string, string> = { weiss: "Weiß", schwarz: "Schwarz" };
const TECHNIK: Record<string, string> = {
  dtf: "DTF-Transferdruck",
  sublimation: "Sublimationsdruck",
};

const GlbStudio = dynamic(() => import("./GlbStudio"), {
  ssr: false,
  loading: () => (
    <div
      className="glb-studio-viewer"
      role="status"
      aria-label="3D-Modell lädt"
    />
  ),
});

/**
 * Katalogartikel (shop_live=false): 3D-Modell + Upload-Vorschau (Jonny 21.11.2026),
 * dazu Preis und Produktdaten aus lib/catalog/sortiment.ts (29.11.2026). Kein Kauf bis Testdruck.
 */
export default function CatalogProductView({
  product,
}: {
  product: ProductRecord;
}) {
  const category = categoryForSku(product.sku);
  const s = getSortiment(product.sku);
  const [farbe, setFarbe] = useState<string>(s?.farben[0] ?? "weiss");
  const details: [string, string][] = s
    ? (
        [
          ["Rohling", s.rohling],
          [
            "Material",
            [s.material, s.gsm ? `${s.gsm} g/m²` : ""]
              .filter(Boolean)
              .join(" · "),
          ],
          ["Farben", s.farben.map((f) => FARBE[f] ?? f).join(", ")],
          ["Größen", s.groessen.join(", ")],
          ["Maße", s.masse],
          ["Druck", s.technik.map((t) => TECHNIK[t] ?? t).join(" oder ")],
          ["Druckfläche", s.druckflaeche],
        ] as [string, string][]
      ).filter(([, v]) => v)
    : [];

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(180deg, #0c0c0d 0%, #0a0a0a 100%)",
        color: "#fff",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <SiteHeader />

      <main id="main-content" className="glb-product">
        <GlbStudio
          profileId={PREVIEW_PROFILE_ID}
          modelPath={modellPfad(product.sku)}
          productName={product.name}
          previewOnly
          garmentColor={farbe === "schwarz" ? "#141414" : "#ffffff"}
        />

        <div className="glb-product-buy">
          <p className="plt-label" style={{ color: "#a0a0a0", margin: 0 }}>
            SKU {product.sku}
          </p>
          <h1
            style={{
              fontSize: "1.9rem",
              fontWeight: 900,
              margin: 0,
              color: "#fff",
              letterSpacing: "-0.02em",
              lineHeight: 1.1,
            }}
          >
            {product.name}
          </h1>
          {s && (
            <div>
              <p
                data-testid="catalog-price"
                style={{ fontSize: "1.75rem", fontWeight: 800, margin: 0 }}
              >
                {formatEuro(s.vk, "de")}
              </p>
              {/* PAngV: Endpreis, Steuerhinweis und Versandkosten direkt beim Preis */}
              <p
                style={{
                  fontSize: "0.78rem",
                  color: "#a0a0a0",
                  margin: "0.25rem 0 0",
                }}
              >
                Endpreis · gem. § 19 UStG keine Umsatzsteuer · zzgl.{" "}
                <a href="/versand">Versandkosten</a>
              </p>
            </div>
          )}
          {s && s.farben.length > 1 && (
            <div
              style={{ display: "flex", gap: "0.4rem" }}
              role="group"
              aria-label="Farbe"
            >
              {s.farben.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={farbe === f}
                  onClick={() => setFarbe(f)}
                  className={`plt-size-btn${farbe === f ? " plt-size-btn-active" : ""}`}
                >
                  <Walze>{FARBE[f] ?? f}</Walze>
                </button>
              ))}
            </div>
          )}
          <ProduktAnsicht sku={product.sku} farbe={farbe} name={product.name} />
          {details.length > 0 && (
            <dl
              className="catalog-details"
              style={{ margin: 0, display: "grid", gap: "0.35rem" }}
            >
              {details.map(([k, v]) => (
                <div
                  key={k}
                  style={{ display: "flex", gap: "0.6rem", fontSize: "0.9rem" }}
                >
                  <dt style={{ color: "#a0a0a0", minWidth: "6.5rem" }}>{k}</dt>
                  <dd style={{ margin: 0, color: "#e6e6e6" }}>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <p
            style={{
              display: "inline-flex",
              alignSelf: "flex-start",
              margin: 0,
              padding: "0.6rem 1rem",
              background: "rgba(76, 175, 80, 0.1)",
              border: "1px solid rgba(76, 175, 80, 0.3)",
              borderRadius: "12px",
              color: "#6fcf73",
              fontWeight: 600,
            }}
          >
            Bald verfügbar
          </p>
          {s && (
            <p
              style={{
                margin: 0,
                fontSize: "0.82rem",
                color: "#a0a0a0",
                lineHeight: 1.5,
              }}
            >
              Bestellbar, sobald der Testdruck in unserer Werkstatt freigegeben
              ist.
            </p>
          )}
          <a
            href={category ? `/categories/${category}` : "/"}
            className="plt-btn-secondary"
            style={{ alignSelf: "flex-start", textDecoration: "none" }}
          >
            <Walze>← Zurück zum Katalog</Walze>
          </a>
        </div>
      </main>
    </div>
  );
}
