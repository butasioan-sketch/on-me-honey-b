/**
 * Freigabe-Gate für `shop_live` (OPORD Phase 7.3).
 *
 * Ein SKU darf nur kaufbar sein, wenn jede Prüfung grün ist. Das Gate
 * ändert keinen Status. Es meldet, was fehlt, und der Test
 * `tests/e2e/release-gate.spec.ts` schlägt fehl, sobald irgendwo
 * `shop_live` gesetzt ist, ohne dass das Gate grün ist.
 */
import { PRODUCTS_133, type Product133 } from "@/lib/products-all-133";
import {
  CATALOG,
  getAtelierModelPath,
  PRODUCT_FAMILIES,
} from "@/lib/catalog/families";
import { GARMENT_PROFILES } from "@/lib/print-spec";
import { PRODUCT_FLAT } from "@/lib/pricing";
import { getProduct } from "@/lib/products";

export type GateCheckId =
  | "catalog"
  | "blank"
  | "photo"
  | "runtimeId"
  | "price"
  | "printProfile"
  | "productionPath"
  | "physicalTestPrint"
  | "notBlocked"
  | "jonnyOk";

export interface GateCheck {
  id: GateCheckId;
  label: string;
  ok: boolean;
  detail: string;
}

export interface GateResult {
  sku: string;
  ok: boolean;
  checks: GateCheck[];
  /** Irgendeine Quelle meldet shop_live (Register, Katalog oder Familie). */
  flaggedLive: boolean;
}

export {
  RELEASE_APPROVALS,
  PRODUCTION_EVIDENCE,
  type Evidence,
  type ProductionEvidence,
} from "@/lib/catalog/freigaben";
import {
  RELEASE_APPROVALS,
  PRODUCTION_EVIDENCE,
  isBlockedSku,
  SOFORT_VERFUEGBAR,
} from "@/lib/catalog/freigaben";

/**
 * Bekannte Ausnahmen für bereits live geschaltete SKUs. Nur die genannten
 * Prüfungen dürfen offen sein; jede weitere Lücke lässt den Test scheitern.
 */
export const LIVE_EXCEPTIONS: Record<
  string,
  { open: GateCheckId[]; reason: string }
> = {
  "001": {
    open: ["physicalTestPrint"],
    reason: "Live seit 07/2026, physischer Testdruck offen (Projekt-CLAUDE.md)",
  },
  "015": {
    open: ["physicalTestPrint"],
    reason: "Live seit 07/2026, physischer Testdruck offen (Projekt-CLAUDE.md)",
  },
};

/** Sperre der 11-in-1-Aufsätze: gemeinsame Quelle in lib/catalog/freigaben.ts */
export { isBlockedSku };

function blankOk(p: Product133): boolean {
  const b = p.blank.trim().toLowerCase();
  return b.length > 0 && !/offen|kandidat/.test(b);
}

export function checkReleaseGate(sku: string): GateResult {
  const reg = PRODUCTS_133.find((p) => p.sku === sku);
  const rec = CATALOG[sku];
  const family = rec ? PRODUCT_FAMILIES[rec.familyId] : undefined;
  // Live-Produkte haben eine eigene Shop-ID (1/2); Sortiment-Artikel laufen unter ihrer SKU.
  const shopId = rec ? (rec.shopId ?? sku) : null;
  const profile = shopId ? GARMENT_PROFILES[shopId] : undefined;
  const runtimeProduct = shopId ? getProduct(shopId) : undefined;
  const runtimePrice = shopId ? PRODUCT_FLAT[shopId] : undefined;
  const evidence = PRODUCTION_EVIDENCE[sku];
  const atelierPath = rec ? getAtelierModelPath(rec) : null;
  const pathOk =
    !!evidence &&
    (evidence.mode === "3d"
      ? atelierPath === evidence.asset
      : !!reg?.hasPhoto && evidence.asset.length > 0);

  const checks: GateCheck[] = [
    {
      id: "catalog",
      label: "Im Register und im Katalog",
      ok: !!reg && !!rec,
      detail: !reg
        ? "fehlt in products-all-133"
        : !rec
          ? "fehlt in CATALOG"
          : "ok",
    },
    {
      id: "blank",
      label: "Rohling gesourct",
      ok: !!reg && blankOk(reg),
      detail: reg ? reg.blank || "leer" : "—",
    },
    {
      id: "photo",
      label: "Produktfoto",
      ok: !!reg?.hasPhoto,
      detail: reg?.hasPhoto ? "vorhanden" : "fehlt",
    },
    {
      id: "runtimeId",
      label: "Aktives Laufzeitprodukt mit passender Katalog- und Register-ID",
      ok: !!runtimeProduct && (rec?.shopId ? reg?.id === shopId : true),
      detail: shopId
        ? `shopId ${shopId}, Register-ID ${reg?.id || "leer"}, Laufzeitprodukt ${runtimeProduct ? "aktiv" : "fehlt"}`
        : "keine shopId",
    },
    {
      id: "price",
      label: "VK > 0 und gleich Produktseiten- und Checkout-Preis",
      ok:
        !!reg &&
        reg.price > 0 &&
        runtimePrice === reg.price &&
        runtimeProduct?.price === reg.price,
      detail: `Register ${reg?.price ?? "—"} €, Produktseite ${runtimeProduct?.price ?? "fehlt"}, Checkout ${runtimePrice ?? "fehlt"}`,
    },
    {
      id: "printProfile",
      label: "Druckprofil vorhanden, Overlay nicht als unverifiziert markiert",
      ok: !!profile && profile.overlayVerified !== false,
      detail: !profile
        ? "kein GARMENT_PROFILE"
        : profile.overlayVerified === false
          ? "overlayVerified: false"
          : "ok",
    },
    {
      id: "productionPath",
      label: "Belegter Produktionspfad (3D geprüft oder Foto + 2D)",
      ok: pathOk,
      detail: !evidence
        ? "kein Nachweis"
        : evidence.mode === "3d" && atelierPath !== evidence.asset
          ? `3D-Nachweis ${evidence.asset} passt nicht zum Atelier-Modell (${atelierPath ?? "ohne Modell"})`
          : `${evidence.mode.toUpperCase()} · ${evidence.asset} · ${evidence.assetCheck.date} ${evidence.assetCheck.source}`,
    },
    {
      id: "physicalTestPrint",
      label: "Physischer Testdruck gegen Vorschau und PDF",
      ok: !!evidence?.physicalTestPrint,
      detail: evidence?.physicalTestPrint
        ? `${evidence.physicalTestPrint.date} · ${evidence.physicalTestPrint.source}`
        : "fehlt",
    },
    {
      id: "notBlocked",
      label: "Nicht gesperrt (11-in-1) oder Sperre belegt aufgehoben",
      ok: !isBlockedSku(sku) || !!evidence?.blockLifted,
      detail: !isBlockedSku(sku)
        ? "ok"
        : evidence?.blockLifted
          ? `aufgehoben ${evidence.blockLifted.date} · ${evidence.blockLifted.source}`
          : "SKU 102–133 gesperrt",
    },
    {
      id: "jonnyOk",
      label: "Betreiberfreigabe",
      ok: sku in RELEASE_APPROVALS,
      detail: RELEASE_APPROVALS[sku]
        ? `${RELEASE_APPROVALS[sku].date} · ${RELEASE_APPROVALS[sku].source}`
        : "fehlt",
    },
  ];

  return {
    sku,
    ok: checks.every((c) => c.ok),
    checks,
    flaggedLive:
      reg?.status === "shop_live" ||
      !!rec?.shop_live ||
      (!!family?.shop_live && !!rec?.shopId) ||
      // zur Laufzeit kaufbar (lib/products.ts) – darf nie ohne grünes Gate passieren
      !!runtimeProduct,
  };
}

/**
 * Von Jonnys Entscheidung „alles sofort verfügbar“ (SOFORT_VERFUEGBAR, 18.12.2026) gedeckt:
 * alles, was erst der physische Testdruck bzw. die Einzelfreigabe belegt. NICHT gedeckt
 * (bleibt Pflicht): Katalog, Rohling, Shop-ID, Preis und ein vorhandenes Druckprofil.
 */
const SOFORT_GEDECKT: GateCheckId[] = [
  "photo",
  "productionPath",
  "physicalTestPrint",
  "notBlocked",
  "jonnyOk",
];

/** Offene Prüfungen, die nicht durch LIVE_EXCEPTIONS gedeckt sind. */
export function uncoveredGaps(result: GateResult): GateCheckId[] {
  const allowed: GateCheckId[] = [
    ...(LIVE_EXCEPTIONS[result.sku]?.open ?? []),
    ...(SOFORT_VERFUEGBAR.an ? SOFORT_GEDECKT : []),
  ];
  return result.checks
    .filter((c) => {
      if (c.ok || allowed.includes(c.id)) return false;
      // Druckprofil: vorhanden ist Pflicht, nur „noch nicht testgedruckt“ ist gedeckt
      if (
        SOFORT_VERFUEGBAR.an &&
        c.id === "printProfile" &&
        c.detail !== "kein GARMENT_PROFILE"
      )
        return false;
      return true;
    })
    .map((c) => c.id);
}

export function releaseReport(): GateResult[] {
  return PRODUCTS_133.map((p) => checkReleaseGate(p.sku));
}
