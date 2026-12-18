import * as THREE from "three";

/**
 * Rohlingfarbe in der Galaxie (Prüfung 17.12.2026): Produkte, die es nur in Schwarz gibt,
 * standen auf der Startseite weiß da, auf der Produktseite aber schwarz. Die Galaxie zeigt
 * jetzt dieselbe Farbe wie die Produktseite (erste Rohlingfarbe, wie CatalogProductView).
 */
const ERSTE_FARBE = new Map<string, string>();
/** wie CatalogProductView: garmentColor für Schwarz */
// etwas heller als auf der Produktseite (#141414): die Galaxie hat keine Umgebungsspiegelung,
// Modelle ohne Textur blieben mit #141414/#262422 reine Schattenrisse → Anthrazit (Foto 18.12.2026)
const SCHWARZ = "#46423d";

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
      // gleiche Stoffwerte wie die Produktseite (lib/oberflaeche.ts, „stoff“): Glanzschimmer
      // statt flachem Schattenriss (Jonny 16.12.2026: schwarze Rohlinge nur Schattenrisse)
      const c = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(SCHWARZ),
        map: s.map ?? null,
        normalMap: s.normalMap ?? null,
        roughnessMap: s.roughnessMap ?? null,
        aoMap: s.aoMap ?? null,
        roughness: 0.78,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color("#d9d2c4"),
        envMapIntensity: 0.7,
        side: THREE.DoubleSide,
      });
      if (s.normalScale) c.normalScale.copy(s.normalScale);
      mat.dispose(); // nur das Material – Texturen nutzt das neue weiter
      return c;
    };
    m.material = Array.isArray(m.material)
      ? m.material.map(tint)
      : tint(m.material);
  });
}
