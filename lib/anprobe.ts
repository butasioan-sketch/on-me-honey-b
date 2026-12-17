/**
 * Schaufensterpuppen-Anprobe (Jonny 17.12.2026): Kleidungsstück in echter Größe an einer
 * neutralen Figur (Frau, Mann, Junge, Mädchen), 360° drehbar, mit dem Motiv des Kunden.
 *
 * Erzeugt mit scripts/anprobe/ (Körper: MakeHuman, CC0 1.0 – Basismodell,
 * Targets und Exporte frei nutzbar). Je Paar aus SKU und Figur liegen:
 *   /models/anprobe/<sku>-<figur>.glb   Kleidungsstück, Stoff an den Körper angelegt (gleiche UV/Textur)
 *   /models/anprobe/<sku>-<figur>.json  Bitmaske der vom Stoff verdeckten Körperflächen
 * und je Figur /models/anprobe/puppe-<figur>.glb.
 */
export type Figur = "frau" | "mann" | "junge" | "maedchen";

/** Welche Figuren es je SKU gibt (Reihenfolge = Reihenfolge der Knöpfe). */
export const ANPROBE: Record<string, Figur[]> = {
  "001": ["frau", "mann"],
  "002": ["frau"],
  "003": ["mann"],
  "004": ["maedchen", "junge"],
};

/** Live-Produkte laufen unter Shop-ID; ihre SKU für die Anprobe. */
const SHOP_SKU: Record<string, string> = { "1": "001" };

export function anprobeSku(id: string | undefined | null): string | null {
  if (!id) return null;
  const sku = SHOP_SKU[id] ?? id;
  return ANPROBE[sku] ? sku : null;
}

export const puppePfad = (f: Figur) => `/models/anprobe/puppe-${f}.glb`;
export const kleidPfad = (sku: string, f: Figur) =>
  `/models/anprobe/${sku}-${f}.glb`;
export const passungPfad = (sku: string, f: Figur) =>
  `/models/anprobe/${sku}-${f}.json`;

/** Verdeckte Dreiecke aus der Bitmaske (LSB zuerst, je Dreieck ein Bit). */
export function verdeckteDreiecke(b64: string): Uint8Array {
  const bin = atob(b64);
  const bits = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bits[i] = bin.charCodeAt(i);
  return bits;
}

export function istVerdeckt(bits: Uint8Array, dreieck: number): boolean {
  return ((bits[dreieck >> 3] >> (dreieck & 7)) & 1) === 1;
}
