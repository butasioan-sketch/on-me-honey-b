/**
 * Pfad zum 3D-Modell eines Sortiment-Artikels.
 * Erneuerte Modelle bekommen einen Versionszusatz, damit Browser und CDN
 * (Cache-Control max-age=1 Tag + stale-while-revalidate) nicht das alte Modell zeigen.
 */
const MODELL_VERSION: Record<string, number> = {
  // Dezember 2026: Tripo-Modelle (Foto → 3D), in der Cloud reduziert und geprüft
  // 15.12.2026 (perf/glb-schlank): weld + simplify ≤ ~150k Vertices (error ≤ 0.001), Texturen 1024² → Version +1
  "027": 2,
  "028": 3,
  "029": 3,
  "032": 2,
  "033": 2,
  "034": 2,
  "035": 2,
  "037": 2,
  "038": 2,
  "039": 2,
  "041": 3,
  "042": 3,
  "043": 2,
  "048": 3,
  "049": 3,
  "054": 2,
  "062": 2,
  "075": 3,
  "077": 4,
  "094": 3,
  "095": 3,
  "097": 4,
  "098": 3,
  "117": 2,
  "118": 2,
  "119": 2,
  "122": 2,
};

/**
 * Neue Datei statt Überschreiben (fertige GLBs werden nie überschrieben): die alte -v1 bleibt
 * liegen. 18.12.2026 Einzelprüfung: Proportionen auf Lieferantenmaße (scripts/glb-scale.mjs)
 * – 052 Kissenbezug 40 × 40 cm, 059 Tischläufer 40 × 120 cm.
 */
const MODELL_DATEI: Record<string, string> = {
  "052": "052-v2.glb",
  "059": "059-v2.glb",
};

export function modellPfad(sku: string): string {
  const datei = MODELL_DATEI[sku];
  if (datei) return `/models/sku/${datei}`;
  const v = MODELL_VERSION[sku];
  return `/models/sku/${sku}-v1.glb${v ? `?v=${v}` : ""}`;
}
