// Realistische Oberflächen je Rohling (Jonny 13.12.2026: „sehr realistisch und high quality“).
//
// Messung 13.12.: 41 von 121 Produktmodellen ohne Textur, nur 7 mit Farbtextur – alle bekamen
// dasselbe flache Material, Keramik sah aus wie Stoff wie Aluminium. Hier wird aus Rohling und
// Material (lib/catalog/sortiment.ts) die Oberflächenart abgeleitet und ein physikalisches
// Material gebaut: Stoff mit Webstruktur und Sheen, Keramik mit Glasur, beschichtetes Metall,
// Acryl/Glas, Holz, Leder. Vorhandene Texturen und Normalmaps der Modelle bleiben erhalten.
import * as THREE from "three";
import { SORTIMENT } from "@/lib/catalog/sortiment";

export type Oberflaeche =
  | "stoff"
  | "keramik"
  | "metall"
  | "edelstahl"
  | "acryl"
  | "holz"
  | "leder"
  | "kunststoff";

// Reihenfolge zählt: erste passende Regel gewinnt („Kunststofftasse“ vor „Tasse“)
const REGELN: [RegExp, Oberflaeche][] = [
  [/edelstahl/i, "edelstahl"],
  [
    /kunststofftasse|kugelschreiber|türschild aus kunststoff|pet-einban/i,
    "kunststoff",
  ],
  [/kreises an einer kette/i, "metall"],
  [/geschenkanhänger/i, "holz"],
  [/keramik|teller|tasse|fliese|marmor|emaille/i, "keramik"],
  [/acryl|glas|hochglanz-tischset/i, "acryl"],
  [/alumin|metall/i, "metall"],
  [/leder/i, "leder"],
  [/holz|mdf|sperrholz|hardboard|hartfaser|karton|puzzle/i, "holz"],
];

/** Oberflächenart eines Produkts (Shop-ID 1/2 = Textil, sonst SKU aus dem Sortiment). */
export function oberflaecheFuer(productId: string): Oberflaeche {
  const e = SORTIMENT[productId];
  if (!e) return "stoff";
  const text = `${e.rohling} ${e.material}`;
  for (const [re, art] of REGELN) if (re.test(text)) return art;
  return "stoff";
}

interface Werte {
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  envMapIntensity: number;
  /** Webstruktur als Normalmap (nur mit UV-Koordinaten) */
  gewebe: boolean;
}

const WERTE: Record<Oberflaeche, Werte> = {
  stoff: {
    roughness: 0.92,
    metalness: 0,
    clearcoat: 0,
    clearcoatRoughness: 0,
    sheen: 0.7,
    sheenRoughness: 0.75,
    envMapIntensity: 0.7,
    gewebe: true,
  },
  keramik: {
    roughness: 0.18,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 1.1,
    gewebe: false,
  },
  // Sublimationsrohlinge aus Aluminium sind weiß beschichtet: Lackglanz, kaum Metallcharakter
  metall: {
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 1.1,
    gewebe: false,
  },
  edelstahl: {
    roughness: 0.28,
    metalness: 0.2,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 1.1,
    gewebe: false,
  },
  acryl: {
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 1.3,
    gewebe: false,
  },
  holz: {
    roughness: 0.72,
    metalness: 0,
    clearcoat: 0.15,
    clearcoatRoughness: 0.5,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 0.8,
    gewebe: false,
  },
  leder: {
    roughness: 0.55,
    metalness: 0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
    sheen: 0.3,
    sheenRoughness: 0.5,
    envMapIntensity: 0.9,
    gewebe: false,
  },
  kunststoff: {
    roughness: 0.32,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    sheen: 0,
    sheenRoughness: 0,
    envMapIntensity: 1,
    gewebe: false,
  },
};

let gewebeTextur: THREE.CanvasTexture | null = null;
/** Feine Leinwandbindung als Normalmap (einmal erzeugt, gekachelt) */
function gewebe(): THREE.CanvasTexture | null {
  if (gewebeTextur) return gewebeTextur;
  if (typeof document === "undefined") return null;
  const n = 128;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(n, n);
  const faeden = 16; // Fäden je Kachel
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const fx = ((x / n) * faeden) % 1;
      const fy = ((y / n) * faeden) % 1;
      const ueber =
        (Math.floor((x / n) * faeden) + Math.floor((y / n) * faeden)) % 2 === 0;
      // Faden als Halbzylinder: Neigung quer zur Fadenrichtung
      const nx = ueber ? Math.cos(fx * Math.PI) * 0.35 : 0;
      const ny = ueber ? 0 : Math.cos(fy * Math.PI) * 0.35;
      const i = (y * n + x) * 4;
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(24, 24);
  t.colorSpace = THREE.NoColorSpace;
  gewebeTextur = t;
  return t;
}

/**
 * Baut aus einem vorhandenen Modellmaterial ein physikalisches Material der Oberflächenart.
 * Texturen (Farbe, Normal-, Rauheits-, AO-Map) werden übernommen; Farbe = Rohlingfarbe.
 */
export function veredle(
  original: THREE.Material,
  art: Oberflaeche,
  farbe: string,
  hatUV: boolean,
): THREE.MeshPhysicalMaterial {
  const w = WERTE[art];
  const o = original as THREE.MeshStandardMaterial;
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(farbe),
    map: o.map ?? null,
    normalMap: o.normalMap ?? null,
    roughnessMap: o.roughnessMap ?? null,
    aoMap: o.aoMap ?? null,
    roughness: w.roughness,
    metalness: w.metalness,
    clearcoat: w.clearcoat,
    clearcoatRoughness: w.clearcoatRoughness,
    sheen: w.sheen,
    sheenRoughness: w.sheenRoughness,
    sheenColor: new THREE.Color(farbe).lerp(new THREE.Color("#ffffff"), 0.6),
    envMapIntensity: w.envMapIntensity,
    side: THREE.DoubleSide,
  });
  if (o.normalScale) m.normalScale.copy(o.normalScale);
  if (!m.normalMap && w.gewebe && hatUV) {
    const g = gewebe();
    if (g) {
      m.normalMap = g;
      m.normalScale.set(0.35, 0.35);
    }
  }
  m.name = `${o.name || "material"}·${art}`;
  return m;
}

/** Druck wirkt je Oberfläche anders: matt im Stoff, glänzend unter Glasur/Lack */
export function druckWerte(art: Oberflaeche): {
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
} {
  switch (art) {
    case "stoff":
      return { roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0 };
    case "holz":
    case "leder":
      return { roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.4 };
    default:
      return { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 };
  }
}

/**
 * Fotostudio als Umgebung: dunkler Raum, große Softbox oben vorn, zwei Streiflichter seitlich,
 * Kante hinten. Ergibt saubere Glanzkanten auf Keramik/Lack und weiche Übergänge auf Stoff.
 */
export function studioSzene(): THREE.Scene {
  const s = new THREE.Scene();
  const raum = new THREE.Mesh(
    new THREE.BoxGeometry(20, 12, 20),
    new THREE.MeshBasicMaterial({ color: "#2a2724", side: THREE.BackSide }),
  );
  raum.position.y = 3;
  s.add(raum);
  const box = (
    b: number,
    h: number,
    staerke: number,
    p: [number, number, number],
    ziel: [number, number, number] = [0, 0, 0],
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(b, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 1, 1).multiplyScalar(staerke),
        side: THREE.DoubleSide,
      }),
    );
    m.position.set(...p);
    m.lookAt(...ziel);
    s.add(m);
  };
  box(7, 4, 6, [0, 6, 4]); // Hauptlicht oben vorn
  box(2.5, 7, 3.2, [-7, 2, 2]); // Streiflicht links
  box(2.5, 7, 2.4, [7, 2, 1]); // Streiflicht rechts
  box(8, 1.5, 2.5, [0, 4, -7]); // Kante hinten
  box(10, 10, 0.5, [0, -2.5, 0], [0, 10, 0]); // Aufheller vom Boden (Tisch)
  return s;
}
