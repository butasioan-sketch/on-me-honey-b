/**
 * Pfad zum 3D-Modell eines Sortiment-Artikels.
 * Erneuerte Modelle bekommen einen Versionszusatz, damit Browser und CDN
 * (Cache-Control max-age=1 Tag + stale-while-revalidate) nicht das alte Modell zeigen.
 */
const MODELL_VERSION: Record<string, number> = {
  // Dezember 2026: Tripo-Modelle (Foto → 3D), in der Cloud reduziert und geprüft
  "027": 2,
  "028": 2,
  "029": 2,
  "038": 2,
  "039": 2,
  "041": 2,
  "042": 2,
  "048": 2,
  "049": 2,
  "054": 2,
  "075": 2,
  "077": 2,
  "094": 2,
  "095": 2,
  "097": 2,
  "098": 2,
};

export function modellPfad(sku: string): string {
  const v = MODELL_VERSION[sku];
  return `/models/sku/${sku}-v1.glb${v ? `?v=${v}` : ""}`;
}
