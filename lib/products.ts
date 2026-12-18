import { Locale } from "./i18n";
import { SORTIMENT, type SortimentEintrag } from "./catalog/sortiment";
import { istFreigegeben, SOFORT_VERFUEGBAR } from "./catalog/freigaben";
import { PRODUCTS_133 } from "./products-all-133";

export interface ShirtColor {
  key: string;
  hex: string;
  label: Record<Locale, string>;
}

export const SHIRT_COLORS: ShirtColor[] = [
  {
    key: "weiss",
    hex: "#f5f5f5",
    label: { de: "Weiß", ro: "Alb", en: "White" },
  },
];

/** Rohlingfarben im Sortiment (Jonny 28.11.2026: nur Schwarz und Weiß). */
export const ROHLING_FARBEN: Record<"weiss" | "schwarz", ShirtColor> = {
  weiss: SHIRT_COLORS[0],
  schwarz: {
    key: "schwarz",
    hex: "#141414",
    label: { de: "Schwarz", ro: "Negru", en: "Black" },
  },
};

/** Ohne Größenwahl (Tasse, Kissen …) gibt es genau eine Größe. */
export const EINHEITSGROESSE = "Einheitsgröße";

export interface Product {
  id: string;
  slug: string;
  price: number;
  color: string;
  textColor: string;
  sizes: string[];
  fits: string[];
  colors: ShirtColor[];
  material: string;
  weight: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  tags: string[];
  active: boolean;
  createdAt: string;
}

// ESSENTIAL COLLECTION — genau 2 Produkte (alles weiß, 100% Polyester / AirFit Performance Fabric,
// gleicher Aufbau: Atelier, 360°, Freeze, PDF). Brand-Zeile:
//   Essential Collection · AirFit Pro [Shorts] · AirFit Performance Fabric · Unisex · Maßgefertigt
// P1 + P2 LIVE. Essential Set (1x Tee + 1x Shorts) = 74.99 (siehe lib/pricing.ts, Stand 18.10.2026).
// Shorts-Overlay/Placement (lib/print-spec.ts GARMENT_PROFILES['2']) ist eine ERSTVERSION,
// visuell aus den Referenzfotos geschätzt — noch nicht durch physischen Testdruck verifiziert.
// Siehe: ~/Schreibtisch/MeinVault/ClaudeData/BRAND-ESSENTIAL-COLLECTION-2PRODUKTE.md
// Produktion: Epson F100 SureColor Polyester-Sublimationsdruck, selbstfinanziert.
// Blanks: T-Shirt JN827 (165 g/m², EK 16,40€), Shorts JN387 (135 g/m², EK 10,60€).
// Preise: T-Shirt 44,99€, Shorts 39,99€, Bundle 74,99€.
export const PRODUCTS: Product[] = [
  {
    id: "1",
    slug: "essential-polyester",
    price: 44.99,
    color: "#f5f5f5",
    textColor: "#000",
    sizes: ["S", "M", "L", "XL", "XXL"],
    fits: ["Unisex"],
    colors: SHIRT_COLORS,
    material:
      "AirFit Performance Fabric — 100% Polyester (165 g/m², sublimationsgeeignet)",
    weight: "165g/m²",
    name: {
      de: "AirFit Pro",
      ro: "AirFit Pro",
      en: "AirFit Pro",
    },
    description: {
      de: "AirFit Performance Fabric · 165 g/m² · Vollflächiger Sublimationsdruck 210 × 297 mm · Unisex",
      ro: "AirFit Performance Fabric · 165 g/m² · Sublimare integrală 210 × 297 mm · Unisex",
      en: "AirFit Performance Fabric · 165 gsm · Full-area sublimation 210 × 297 mm · Unisex",
    },
    tags: [
      "essential",
      "polyester",
      "sublimation",
      "hell",
      "basic",
      "tee",
      "jn827",
    ],
    active: true,
    createdAt: "2026-01-01",
  },
  // P2 — Unisex Laufshorts. Blank: James & Nicholson JN387 (100% PE, 135 g/m², S–XXL, Kordelbund, ohne Innenslip).
  {
    id: "2",
    slug: "airfit-pro-shorts",
    price: 39.99,
    color: "#f5f5f5",
    textColor: "#000",
    sizes: ["S", "M", "L", "XL", "XXL"],
    fits: ["Unisex"],
    colors: SHIRT_COLORS,
    material:
      "AirFit Performance Fabric — 100% Polyester (135 g/m², sublimationsgeeignet)",
    weight: "135g/m²",
    name: {
      de: "AirFit Pro Shorts",
      ro: "AirFit Pro Shorts",
      en: "AirFit Pro Shorts",
    },
    description: {
      de: "AirFit Performance Fabric · 135 g/m² · Vollflächiger Sublimationsdruck · Unisex Laufshorts",
      ro: "AirFit Performance Fabric · 135 g/m² · Sublimare integrală · Pantaloni scurți unisex",
      en: "AirFit Performance Fabric · 135 gsm · Full-area sublimation · Unisex running shorts",
    },
    tags: ["essential", "polyester", "shorts", "jn387", "sublimation"],
    active: true,
    createdAt: "2026-07-19",
  },
];

const TECHNIK_TEXT: Record<string, Record<Locale, string>> = {
  dtf: {
    de: "DTF-Transferdruck",
    ro: "Transfer DTF",
    en: "DTF transfer print",
  },
  sublimation: {
    de: "Sublimationsdruck",
    ro: "Sublimare",
    en: "Sublimation print",
  },
};

function sortimentProdukt(e: SortimentEintrag): Product {
  const reg = PRODUCTS_133.find((p) => p.sku === e.sku);
  const name = reg?.name ?? { de: e.rohling, ro: e.rohling, en: e.rohling };
  const material = [e.material, e.gsm ? `${e.gsm} g/m²` : ""]
    .filter(Boolean)
    .join(" · ");
  const druck = (l: Locale) =>
    e.technik.map((t) => TECHNIK_TEXT[t]?.[l] ?? t).join(" / ");
  return {
    id: e.sku,
    slug: `sku-${e.sku}`,
    price: e.vk,
    color: e.farben[0] === "schwarz" ? "#141414" : "#f5f5f5",
    textColor: e.farben[0] === "schwarz" ? "#fff" : "#000",
    sizes: e.groessen.length ? e.groessen : [EINHEITSGROESSE],
    fits: [],
    colors: e.farben.map((f) => ROHLING_FARBEN[f]),
    material: material || e.rohling,
    weight: e.gsm ? `${e.gsm}g/m²` : "",
    name,
    description: {
      de: [e.rohling, material, druck("de"), e.druckflaeche]
        .filter(Boolean)
        .join(" · "),
      ro: [e.rohling, material, druck("ro")].filter(Boolean).join(" · "),
      en: [e.rohling, material, druck("en")].filter(Boolean).join(" · "),
    },
    tags: ["sortiment", ...e.technik],
    // Kaufbar erst nach Betreiberfreigabe + Testdruck (lib/catalog/freigaben.ts)
    // + eigenes Produktfoto nach dem Testdruck (hasPhoto), wie im Release-Gate
    // Jonny 18.12.2026: alles sofort verfügbar (SOFORT_VERFUEGBAR in lib/catalog/freigaben.ts)
    active: SOFORT_VERFUEGBAR.an || (istFreigegeben(e.sku) && !!reg?.hasPhoto),
    createdAt: "2026-11-29",
  };
}

/** Sortiment-Artikel außer den Live-Produkten 001/015 (die laufen über id 1/2). */
export const SORTIMENT_PRODUCTS: Product[] = Object.values(SORTIMENT)
  .filter((e) => e.sku !== "001" && e.sku !== "015")
  .map(sortimentProdukt);

const ALLE: Product[] = [...PRODUCTS, ...SORTIMENT_PRODUCTS];

export function getProduct(id: string): Product | undefined {
  return ALLE.find((p) => p.id === id && p.active);
}

/** Auch noch nicht freigegebene Sortiment-Artikel (Vorschau, Gate, Admin). */
export function getProductIncludingInactive(id: string): Product | undefined {
  return ALLE.find((p) => p.id === id);
}

export function getAllProducts(): Product[] {
  return ALLE.filter((p) => p.active);
}

export function getProductName(product: Product, locale: Locale): string {
  return product.name[locale] || product.name.de;
}

export function getProductDescription(
  product: Product,
  locale: Locale,
): string {
  return product.description[locale] || product.description.de;
}
