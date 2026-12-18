import * as THREE from "three";

/**
 * Rohlingfarbe in der Galaxie (Prüfung 17.12.2026): Produkte, die es nur in Schwarz gibt,
 * standen auf der Startseite weiß da, auf der Produktseite aber schwarz. Die Galaxie zeigt
 * jetzt dieselbe Farbe wie die Produktseite (erste Rohlingfarbe, wie CatalogProductView).
 */
const ERSTE_FARBE = new Map<string, string>();

export function merkeErsteFarben(
  ringe: { produkte: { sku: string; farben: string[] }[] }[],
): void {
  for (const r of ringe)
    for (const p of r.produkte) ERSTE_FARBE.set(p.sku, p.farben[0] ?? "weiss");
}

/** Wie die Produktseite: nur helle, nicht metallische Rohling-Materialien werden eingefärbt. */
export function faerbeRohling(o: THREE.Object3D, sku: string): void {
  if (ERSTE_FARBE.get(sku) !== "schwarz") return;
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const tint = (mat: THREE.Material) => {
      const s = mat as THREE.MeshStandardMaterial;
      if (
        !s.color ||
        s.color.getHSL({ h: 0, s: 0, l: 0 }).l <= 0.55 ||
        (s.metalness ?? 0) >= 0.5
      )
        return mat;
      const c = s.clone();
      c.color.set("#141414");
      mat.dispose();
      return c;
    };
    m.material = Array.isArray(m.material)
      ? m.material.map(tint)
      : tint(m.material);
  });
}
