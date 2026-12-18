/**
 * Freigaben je SKU (aus lib/catalog/release-gate.ts ausgelagert, 29.11.2026).
 * Shop (lib/products.ts) und Gate lesen beide hier, damit „kaufbar“ genau eine Quelle hat:
 * Ein Sortiment-Artikel ist aktiv, sobald Betreiberfreigabe UND physischer Testdruck belegt sind.
 * Freischalten = Testdruck-Beleg in PRODUCTION_EVIDENCE + Eintrag in RELEASE_APPROVALS.
 */
/**
 * Betreiberfreigaben. Ein Eintrag nur mit Quelle, die Jonnys OK belegt.
 * 001/015: Preise final mit Jonny-OK 21.07.2026
 * (MeinVault/ClaudeData/PREISE-UND-BUNDLE-ESSENTIAL.md, Projekt-CLAUDE.md).
 */
export const RELEASE_APPROVALS: Record<
  string,
  { date: string; source: string }
> = {
  "001": { date: "2026-07-21", source: "PREISE-UND-BUNDLE-ESSENTIAL.md" },
  "015": { date: "2026-07-21", source: "PREISE-UND-BUNDLE-ESSENTIAL.md" },
};

export interface Evidence {
  date: string;
  source: string;
}

/**
 * Belegter Produktionspfad je SKU. Ohne Eintrag kein shop_live.
 * - "3d": geprüftes GLB der Familie (glb-verify / Live=Git-Messung).
 * - "2d": validiertes Produktfoto plus Druckvorlage, kein 3D nötig.
 * physicalTestPrint: echter Testdruck gegen Vorschau/PDF (Pflicht).
 * blockLifted: nur für 102–133, aufgehobene 11-in-1-Sperre mit Beleg.
 */
export interface ProductionEvidence {
  mode: "3d" | "2d";
  /** GLB-Pfad (3d) oder Foto/Druckvorlage (2d), relativ zu public/. */
  asset: string;
  assetCheck: Evidence;
  physicalTestPrint?: Evidence;
  blockLifted?: Evidence;
}

export const PRODUCTION_EVIDENCE: Record<string, ProductionEvidence> = {
  "001": {
    mode: "3d",
    asset: "/models/shirt-white-v2.glb",
    assetCheck: {
      date: "2026-10-23",
      source: "OPORD 1.4: Live = Git 261040 B",
    },
  },
  "015": {
    mode: "3d",
    asset: "/models/shorts-white-v1.glb",
    assetCheck: { date: "2026-10-23", source: "OPORD 1.4: Live = Git 61780 B" },
  },
};

/**
 * Jonnys Entscheidung 18.12.2026 (Chat): „bald verfügbar muss weg, alles ist ab sofort
 * verfügbar“. Alle Sortiment-Artikel sind kaufbar, auch vor Testdruck/eigenem Foto.
 * Preis, Rohling, Druckprofil und Katalog prüft das Release-Gate weiterhin hart.
 * Zurück auf Einzelfreigabe: an = false.
 */
export const SOFORT_VERFUEGBAR = {
  an: true,
  date: "2026-12-18",
  source: "Jonny Chat 18.12.2026: „alles ist ab sofort verfügbar“",
} as const;

/** Kaufbar nach Testdruck: Betreiberfreigabe und physischer Testdruck sind belegt. */
export function istFreigegeben(sku: string): boolean {
  const ev = PRODUCTION_EVIDENCE[sku];
  return (
    sku in RELEASE_APPROVALS &&
    !!ev?.physicalTestPrint &&
    // 102–133 nur mit belegt aufgehobener Aufsatz-Sperre (blockLifted)
    (!isBlockedSku(sku) || !!ev.blockLifted)
  );
}

/** 11-in-1-Aufsätze (102–133): Sperre je SKU nur mit Beleg aufheben (blockLifted), z. B. Testdruck
 *  mit dem passenden Aufsatz der VEVOR TL-LZ11001 (Tasse, Cap, Teller, Stift, Schuh). */
export function isBlockedSku(sku: string): boolean {
  const n = Number(sku);
  return n >= 102 && n <= 133;
}
