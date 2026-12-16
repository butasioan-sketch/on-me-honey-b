"use client";

// Cryptex (Jonny 01.12.2026, Vorlage: ChatGPT-Designvorschau „Codex Orbitalis“):
// waagerechter Messing-Cryptex über der Umlaufbahn, eine Scheibe je Kategorie mit Symbol,
// Name und Anzahl. Wählt man eine Scheibe, dreht sie sich einmal, eine Kopie löst sich,
// gleitet nach unten, kippt um 90° von senkrecht auf waagerecht und weitet sich zur Bahn
// der Produkte um das Logo. `fortschrittRef` (0 → 1) liefert die Szene; gezeichnet wird
// ohne React-Updates je Bild.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import { ARM_E } from "@/lib/catalog/galaxie-arm";
import { akzentFuer } from "@/lib/catalog/galaxie-farben";

export const CRYPTEX = {
  /** Scheibenradius */
  R: 1,
  /** Scheibenbreite entlang der Achse */
  B: 0.98,
  /** Mittenabstand zweier Scheiben */
  abstand: 1.06,
  /** Endkappe: Breite und Spitze */
  kappe: 0.42,
  spitze: 0.55,
};

/** x-Lage der Scheibe i (Cryptex mittig um x = 0). */
export function scheibenX(i: number, n: number): number {
  return (i - (n - 1) / 2) * CRYPTEX.abstand;
}

/** Gesamtbreite inklusive Endkappen und Spitzen. */
export function cryptexBreite(n: number): number {
  return n * CRYPTEX.abstand + 2 * (CRYPTEX.kappe + CRYPTEX.spitze);
}

/** Waben-Reaktor (Jonny 16.12.2026): jede Scheibe ist ein sechseckiges Prisma; jede der
 *  sechs Flächen trägt ein Feld, die Vorderseite zeigt genau eins. */
const FELDER = 6;
/** Kanten der Prismen (Ecken des Sechsecks) */
const SEITEN = 6;
/** Drehung um die eigene Achse, damit ein Feld genau nach vorn zeigt. */
const DREH_BASIS = -Math.PI / FELDER;

/** Einfache Gravur-Symbole je Kategorie (Strichzeichnungen, 100 × 100 um 0,0). */
/** Piktogramme als feine Linienkunst (Jonny 16.12.2026: hochwertiger). Jede Funktion legt
 *  nur den Pfad an (Feld −50…50); gezeichnet wird einheitlich in `zeichneSymbol`:
 *  durchscheinende Füllung in Kategoriefarbe, Goldverlauf als Linie, weicher Schein. */
type Pfad = (p: Path2D) => void;
const PFADE: Record<string, Pfad> = {
  bekleidung: (p) => {
    p.moveTo(-15, -38);
    p.bezierCurveTo(-8, -28, 8, -28, 15, -38);
    p.lineTo(42, -26);
    p.lineTo(34, -4);
    p.lineTo(24, -9);
    p.lineTo(24, 38);
    p.quadraticCurveTo(0, 42, -24, 38);
    p.lineTo(-24, -9);
    p.lineTo(-34, -4);
    p.lineTo(-42, -26);
    p.closePath();
  },
  taschen: (p) => {
    p.moveTo(-32, -10);
    p.lineTo(32, -10);
    p.lineTo(36, 38);
    p.lineTo(-36, 38);
    p.closePath();
    p.moveTo(-16, -10);
    p.bezierCurveTo(-16, -40, 16, -40, 16, -10);
  },
  wohnen: (p) => {
    p.moveTo(-36, -4);
    p.lineTo(0, -36);
    p.lineTo(36, -4);
    p.moveTo(-28, -10);
    p.lineTo(-28, 36);
    p.lineTo(28, 36);
    p.lineTo(28, -10);
    p.moveTo(-9, 36);
    p.lineTo(-9, 12);
    p.quadraticCurveTo(0, 4, 9, 12);
    p.lineTo(9, 36);
  },
  geschenke: (p) => {
    p.rect(-32, -12, 64, 50);
    p.rect(-38, -24, 76, 12);
    p.moveTo(0, -24);
    p.lineTo(0, 38);
    p.moveTo(0, -24);
    p.bezierCurveTo(-8, -44, -30, -40, -20, -28);
    p.lineTo(0, -24);
    p.bezierCurveTo(8, -44, 30, -40, 20, -28);
    p.lineTo(0, -24);
  },
  tassen: (p) => {
    p.moveTo(-32, -14);
    p.lineTo(18, -14);
    p.lineTo(16, 30);
    p.quadraticCurveTo(15, 38, 6, 38);
    p.lineTo(-20, 38);
    p.quadraticCurveTo(-29, 38, -30, 30);
    p.closePath();
    p.moveTo(18, -4);
    p.bezierCurveTo(40, -6, 40, 24, 16, 22);
    for (const x of [-18, -6, 6]) {
      p.moveTo(x, -22);
      p.bezierCurveTo(x - 6, -30, x + 6, -34, x, -42);
    }
  },
  caps: (p) => {
    p.moveTo(-36, 12);
    p.bezierCurveTo(-36, -34, 26, -34, 26, 12);
    p.closePath();
    p.moveTo(26, 12);
    p.quadraticCurveTo(50, 12, 48, 22);
    p.quadraticCurveTo(30, 24, 8, 14);
    p.moveTo(-5, -22);
    p.lineTo(-5, 12);
    p.moveTo(-8, -24);
    p.arc(-5, -24, 3, Math.PI, Math.PI * 3);
  },
  teller: (p) => {
    p.arc(0, 0, 30, 0, Math.PI * 2);
    p.moveTo(18, 0);
    p.arc(0, 0, 18, 0, Math.PI * 2);
    p.moveTo(-44, -30);
    p.lineTo(-44, 32);
    p.moveTo(-50, -30);
    p.lineTo(-50, -14);
    p.quadraticCurveTo(-44, -8, -38, -14);
    p.lineTo(-38, -30);
    p.moveTo(44, 32);
    p.lineTo(44, -30);
    p.quadraticCurveTo(52, -16, 44, -4);
  },
  stifte: (p) => {
    const c = Math.SQRT1_2;
    const r = (x: number, y: number): [number, number] => [
      (x - y) * c,
      (x + y) * c,
    ];
    const z = (pts: [number, number][]) => {
      pts.forEach(([x, y], i) => {
        const [u, v] = r(x, y);
        if (i) p.lineTo(u, v);
        else p.moveTo(u, v);
      });
    };
    z([
      [-8, -46],
      [8, -46],
      [8, 22],
      [0, 46],
      [-8, 22],
    ]);
    p.closePath();
    z([
      [-8, 22],
      [8, 22],
    ]);
    z([
      [-8, -30],
      [8, -30],
    ]);
  },
};

/** Zeichnet ein Piktogramm hochwertig: Füllung, Goldlinie mit Verlauf, Schein. */
export function zeichneSymbol(
  g: CanvasRenderingContext2D,
  slug: string,
  farbe: string,
  schein = 22,
): void {
  const p = new Path2D();
  (PFADE[slug] ?? PFADE.geschenke)(p);
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  // 1. weicher Schein in Kategoriefarbe
  g.shadowColor = farbe;
  g.shadowBlur = schein;
  g.strokeStyle = farbe;
  g.globalAlpha = 0.55;
  g.lineWidth = 7;
  g.stroke(p);
  g.globalAlpha = 1;
  g.shadowBlur = 0;
  // 2. durchscheinende Füllung
  g.fillStyle = farbe;
  g.globalAlpha = 0.2;
  g.fill(p);
  g.globalAlpha = 1;
  // 3. Goldlinie mit Verlauf (oben hell, unten satt)
  const v = g.createLinearGradient(0, -48, 0, 48);
  v.addColorStop(0, "#fff6da");
  v.addColorStop(0.5, "#f6d488");
  v.addColorStop(1, "#d9a441");
  g.strokeStyle = v;
  g.lineWidth = 4.2;
  g.stroke(p);
  g.restore();
}

/** Kurzname auf der Scheibe (groß lesbar); der volle Name steht in Leiste und Karte. */
const KURZ: Record<string, string> = {
  bekleidung: "Mode",
  taschen: "Taschen",
  wohnen: "Wohnen",
  geschenke: "Geschenke",
  tassen: "Tassen",
  caps: "Caps",
  teller: "Keramik",
  stifte: "Stifte",
};
export const kurzname = (r: GalaxieRing) => r.kurz ?? KURZ[r.slug] ?? r.name;

/** Name in höchstens drei Zeilen, so groß wie es passt. */
function namensZeilen(
  g: CanvasRenderingContext2D,
  name: string,
  breite: number,
  maxPx = 72,
): { zeilen: string[]; px: number } {
  // „&“ bleibt am vorderen Wort
  const teile = name.replace(" & ", " & ").split(" ");
  for (let px = maxPx; px >= 26; px -= 2) {
    g.font = `700 ${px}px Georgia, "Times New Roman", serif`;
    const zeilen: string[] = [];
    let z = "";
    for (const t of teile) {
      const probe = z ? `${z} ${t}` : t;
      if (g.measureText(probe).width <= breite) z = probe;
      else {
        if (z) zeilen.push(z);
        z = t;
      }
    }
    if (z) zeilen.push(z);
    const passt =
      zeilen.length <= 3 &&
      zeilen.every((l) => g.measureText(l).width <= breite);
    if (passt) return { zeilen, px };
  }
  return { zeilen: [name], px: 26 };
}

/** Mantel einer Scheibe: Pergament-Messing mit vier Feldern (Symbol, Name, Anzahl).
 *  u läuft auf dem Bildschirm nach unten, v nach rechts – jedes Feld wird deshalb um −90°
 *  gedreht gezeichnet und steht dann aufrecht. */
const MANTEL_W = 2048;
const MANTEL_H = Math.round((MANTEL_W * CRYPTEX.B) / (2 * Math.PI * CRYPTEX.R));
const NAME_BREITE = MANTEL_H * 0.8;

/** Eine Schriftgröße für alle Scheiben: die größte, in die jeder Name passt. */
function gemeinsameSchrift(ringe: GalaxieRing[]): number {
  const g = document.createElement("canvas").getContext("2d")!;
  return Math.min(
    ...ringe.map((r) => namensZeilen(g, kurzname(r), NAME_BREITE).px),
  );
}

/** kompakt (schmale Bildschirme): nur großes Symbol und große Zahl – Namen stehen in der Leiste */
function mantelTextur(
  ring: GalaxieRing,
  schrift: number,
  kompakt = false,
): THREE.CanvasTexture {
  const W = MANTEL_W;
  const H = MANTEL_H;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  // Grund: dunkles Glas-Metall, zur Mitte hin leicht aufgehellt (kein Pergament mehr)
  const grund = g.createLinearGradient(0, 0, 0, H);
  grund.addColorStop(0, "#1a130b");
  grund.addColorStop(0.5, "#3b2c19");
  grund.addColorStop(1, "#1a130b");
  g.fillStyle = grund;
  g.fillRect(0, 0, W, H);
  const feld = W / FELDER;
  for (let k = 0; k < FELDER; k++) {
    const x0 = k * feld;
    // feiner Glanz quer über die Fläche
    const glanz = g.createLinearGradient(x0, 0, x0 + feld, 0);
    glanz.addColorStop(0, "rgba(255,220,150,0)");
    glanz.addColorStop(0.5, "rgba(255,220,150,0.06)");
    glanz.addColorStop(1, "rgba(255,220,150,0)");
    g.fillStyle = glanz;
    g.fillRect(x0, 0, feld, H);
    // HUD-Skala: kurze Striche an beiden Rändern
    g.fillStyle = "rgba(243,210,122,0.45)";
    for (let i = 1; i < 12; i++) {
      const xs = x0 + (i * feld) / 12;
      const l = i % 3 === 0 ? H * 0.07 : H * 0.035;
      g.fillRect(xs - 1, H * 0.04, 2, l);
      g.fillRect(xs - 1, H * 0.96 - l, 2, l);
    }
    g.save();
    g.translate(x0 + feld / 2, H / 2);
    g.rotate(-Math.PI / 2);
    // lokal: x = Bildschirm rechts (Breite H), y = Bildschirm unten (Höhe feld)
    // Eckklammern wie ein Zielrahmen
    const rw = H * 0.36;
    const rh = feld * 0.4;
    const ek = Math.min(rw, rh) * 0.28;
    g.strokeStyle = "rgba(243,210,122,0.55)";
    g.lineWidth = 3;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      g.beginPath();
      g.moveTo(sx * rw, sy * rh + -sy * ek);
      g.lineTo(sx * rw, sy * rh);
      g.lineTo(sx * rw + -sx * ek, sy * rh);
      g.stroke();
    }
    const farbe = akzentFuer(ring.slug);
    g.save();
    g.translate(0, -feld * (kompakt ? 0.1 : 0.14));
    const sk = kompakt ? 1.55 : 1.15;
    g.scale(sk, sk);
    zeichneSymbol(g, ring.slug, farbe);
    g.restore();
    // feine Haarlinie zwischen Symbol und Zahl
    const hl = g.createLinearGradient(-H * 0.2, 0, H * 0.2, 0);
    hl.addColorStop(0, "rgba(243,210,122,0)");
    hl.addColorStop(0.5, "rgba(243,210,122,0.8)");
    hl.addColorStop(1, "rgba(243,210,122,0)");
    g.fillStyle = hl;
    g.fillRect(-H * 0.2, feld * (kompakt ? 0.1 : 0.04), H * 0.4, 2);
    // Zahl: leichte Schrift, gleich breite Ziffern, Goldverlauf, feiner Schein
    const zpx = kompakt ? 104 : 76;
    g.font = `300 ${zpx}px Roboto, "Helvetica Neue", "Segoe UI", system-ui, sans-serif`;
    (
      g as CanvasRenderingContext2D & { fontVariantNumeric?: string }
    ).fontVariantNumeric = "tabular-nums";
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
      "4px";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const zy = feld * (kompakt ? 0.27 : 0.25);
    const zv = g.createLinearGradient(0, zy - zpx / 2, 0, zy + zpx / 2);
    zv.addColorStop(0, "#fff8e2");
    zv.addColorStop(0.55, "#f3cf7a");
    zv.addColorStop(1, "#c8923a");
    g.shadowColor = farbe;
    g.shadowBlur = 14;
    g.fillStyle = zv;
    g.fillText(String(ring.anzahl).padStart(2, "0"), 0, zy);
    g.shadowBlur = 0;
    if (!kompakt) {
      g.fillStyle = "rgba(243,210,122,0.8)";
      const { px } = namensZeilen(g, kurzname(ring), NAME_BREITE, schrift);
      g.font = `500 ${Math.min(px, 32)}px Roboto, "Helvetica Neue", system-ui, sans-serif`;
      (
        g as CanvasRenderingContext2D & { letterSpacing?: string }
      ).letterSpacing = "6px";
      g.fillText(kurzname(ring).toUpperCase(), 0, feld * 0.1);
      (
        g as CanvasRenderingContext2D & { letterSpacing?: string }
      ).letterSpacing = "0px";
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Endkappe: dunkles Metall mit feiner Lichtlinie (keine Ranken mehr). */
function kappenTextur(): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const grund = g.createLinearGradient(0, 0, 0, H);
  grund.addColorStop(0, "#0a0806");
  grund.addColorStop(0.5, "#221c12");
  grund.addColorStop(1, "#0a0806");
  g.fillStyle = grund;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(243,210,122,0.8)";
  g.fillRect(0, H / 2 - 2, W, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const KANTE_LEISE = new THREE.Color("#b98f3e");

const glatt = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

export function Cryptex({
  ringe,
  aktiv,
  y,
  fortschrittRef,
  bewegt,
  zielRadius,
  onWaehle,
  istGezogen,
  onRunter,
  akzent = "#ffc847",
  ruhig = false,
  massstab = 1,
}: {
  ringe: GalaxieRing[];
  aktiv: number;
  /** Höhe der Cryptex-Achse über der Bahn */
  y: number;
  /** 0 = Scheibe gerade gewählt, 1 = Bahn steht (bereits geglättet) */
  fortschrittRef: MutableRefObject<number>;
  bewegt: boolean;
  /** Radius der Umlaufbahn, auf den die gelöste Scheibe wächst */
  zielRadius: number;
  onWaehle: (ring: number) => void;
  /** true, solange der Nutzer zieht: dann ist das Loslassen kein Klick */
  istGezogen: () => boolean;
  /** Zeiger auf einer Scheibe gedrückt (Ziehen dreht dann nicht die Bahn) */
  onRunter?: () => void;
  /** Kategorie-Akzent: färbt den Glanz der gewählten Scheibe und die Lichtfahrt */
  akzent?: string;
  /** Bewegung reduzieren: keine Lichtfahrt */
  ruhig?: boolean;
  /** Hochformat (Jonny 16.12.2026): Walze schrumpft, bis sie ganz und mittig ins Bild passt */
  massstab?: number;
}) {
  const n = ringe.length;
  const breite = cryptexBreite(n);
  const invalidate = useThree((s) => s.invalidate);
  const [hover, setHover] = useState<number | null>(null);
  const scheiben = useRef<(THREE.Mesh | null)[]>([]);
  const glanz = useRef<THREE.Mesh>(null);
  const streif = useRef<THREE.Mesh>(null);
  const akzentFarbe = useMemo(() => new THREE.Color(akzent), [akzent]);
  const streifMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 8;
    const g = c.getContext("2d")!;
    const v = g.createLinearGradient(0, 0, 128, 0);
    v.addColorStop(0, "rgba(255,240,200,0)");
    v.addColorStop(0.5, "rgba(255,248,225,1)");
    v.addColorStop(1, "rgba(255,240,200,0)");
    g.fillStyle = v;
    g.fillRect(0, 0, 128, 8);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
  }, []);
  useEffect(
    () => () => {
      streifMat.map?.dispose();
      streifMat.dispose();
    },
    [streifMat],
  );
  const flieger = useRef<THREE.Mesh>(null);
  // Energiestrahl (Jonny 16.12.2026): Ursache → Wirkung sichtbar, von der Scheibe zur Bühne
  const strahl = useRef<THREE.Mesh>(null);
  const strahlTex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 4;
    const g = c.getContext("2d")!;
    const v = g.createLinearGradient(0, 0, 64, 0);
    v.addColorStop(0, "rgba(255,255,255,0)");
    v.addColorStop(0.5, "rgba(255,255,255,1)");
    v.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => strahlTex.dispose(), [strahlTex]);
  const zeit = useRef(0);

  // unter 900 px Canvasbreite wären Namen nur wenige Pixel hoch (Firefox-Test 13.12.: 690 px unlesbar)
  const kompakt = useThree((s) => s.size.width < 900);
  const texturen = useMemo(() => {
    const schrift = gemeinsameSchrift(ringe);
    return ringe.map((r) => mantelTextur(r, schrift, kompakt));
  }, [ringe, kompakt]);
  const kappe = useMemo(() => kappenTextur(), []);
  const materialien = useMemo(
    () =>
      texturen.map((map) => [
        new THREE.MeshBasicMaterial({ map }),
        new THREE.MeshBasicMaterial({ color: "#2c2216" }),
        new THREE.MeshBasicMaterial({ color: "#2c2216" }),
      ]),
    [texturen],
  );
  // Die gelöste Scheibe hat eigene Materialien (sie blendet aus, das Original nicht)
  const fliegerMat = useMemo(
    () => [
      new THREE.MeshBasicMaterial({
        map: texturen[aktiv],
        transparent: true,
        depthWrite: false,
      }),
      new THREE.MeshBasicMaterial({ color: "#c99d45", transparent: true }),
      new THREE.MeshBasicMaterial({ color: "#c99d45", transparent: true }),
    ],
    [texturen, aktiv],
  );
  const gestell = useMemo(
    () => ({
      kappe: new THREE.MeshBasicMaterial({ map: kappe }),
      boden: new THREE.MeshBasicMaterial({ color: "#21190f" }),
      spitze: new THREE.MeshBasicMaterial({ color: "#3a2c1a" }),
      // Lichtkanten der Kappen und Kern der Stirnseiten
      fuge: new THREE.LineBasicMaterial({
        color: "#f3d27a",
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      kern: new THREE.MeshBasicMaterial({
        color: "#ffc847",
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      glanz: new THREE.MeshBasicMaterial({
        color: "#ffc847",
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    }),
    [kappe],
  );
  useEffect(
    () => () => {
      texturen.forEach((t) => t.dispose());
      materialien.flat().forEach((m) => m.dispose());
    },
    [texturen, materialien],
  );
  useEffect(() => () => fliegerMat.forEach((m) => m.dispose()), [fliegerMat]);
  // Lichtkanten: Sechseck-Prismen zeichnen sich mit Linien aus Licht (Waben-Reaktor)
  const kanten = useMemo(() => {
    const prisma = new THREE.CylinderGeometry(
      CRYPTEX.R,
      CRYPTEX.R,
      CRYPTEX.B,
      SEITEN,
    );
    const kap = new THREE.CylinderGeometry(
      CRYPTEX.R * 1.1,
      CRYPTEX.R * 1.1,
      CRYPTEX.kappe,
      SEITEN,
    );
    const geo = {
      scheibe: new THREE.EdgesGeometry(prisma, 1),
      kappe: new THREE.EdgesGeometry(kap, 1),
    };
    prisma.dispose();
    kap.dispose();
    return geo;
  }, []);
  const kantenMat = useMemo(
    () =>
      ringe.map(
        () =>
          new THREE.LineBasicMaterial({
            color: "#b98f3e",
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
      ),
    [ringe],
  );
  useEffect(
    () => () => {
      kanten.scheibe.dispose();
      kanten.kappe.dispose();
    },
    [kanten],
  );
  useEffect(() => () => kantenMat.forEach((m) => m.dispose()), [kantenMat]);
  useEffect(
    () => () => {
      kappe.dispose();
      Object.values(gestell).forEach((m) => m.dispose());
    },
    [kappe, gestell],
  );
  useEffect(() => {
    // Klasse statt body.style.cursor: das „grab“ der Bühne würde den Zeiger sonst überstimmen
    document.body.classList.toggle("cryptex-zeiger", hover !== null);
    invalidate();
    return () => {
      document.body.classList.remove("cryptex-zeiger");
    };
  }, [hover, invalidate]);

  const tmp = useMemo(
    () => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }),
    [],
  );

  useFrame((_, dt) => {
    const e = fortschrittRef.current;
    // Lichtfahrt: ein Lichtstreifen gleitet beim Wechsel einmal über alle Scheiben
    const sw = streif.current;
    if (sw) {
      const t = Math.min(1, e / 0.7);
      sw.visible = !ruhig && e < 0.7;
      // nur über den Scheiben, nicht über die Endkappen hinaus
      sw.position.x = -breite * 0.42 + breite * 0.84 * glatt(t);
      (sw.material as THREE.MeshBasicMaterial).opacity =
        0.85 * Math.sin(Math.PI * t);
    }
    if (bewegt) zeit.current += Math.min(dt, 0.05);
    for (let i = 0; i < n; i++) {
      const m = scheiben.current[i];
      if (!m) continue;
      // Ruhig schaukeln; die gewählte Scheibe dreht sich beim Wählen einmal ganz
      const schaukeln = Math.sin(zeit.current * 0.7 + i * 0.9) * 0.08;
      const dreh =
        i === aktiv
          ? DREH_BASIS + Math.PI * 2 * glatt(e / 0.8)
          : DREH_BASIS + schaukeln;
      m.rotation.set(0, dreh, -Math.PI / 2, "ZXY");
      const vor = i === aktiv ? 1.05 : hover === i ? 1.03 : 1;
      m.scale.set(vor, 1, vor);
      const mats = m.material as THREE.MeshBasicMaterial[];
      // gewählte Scheibe hell, die übrigen treten deutlich zurück (Handy: vorher kaum Unterschied)
      mats[0].color.setScalar(i === aktiv ? 1 : hover === i ? 0.9 : 0.68);
      const km = (m.children[0] as THREE.LineSegments | undefined)?.material as
        | THREE.LineBasicMaterial
        | undefined;
      if (km) {
        km.color.lerp(
          i === aktiv ? akzentFarbe : KANTE_LEISE,
          1 - Math.exp(-Math.min(dt, 0.05) * 6),
        );
        km.opacity =
          i === aktiv
            ? 0.95
            : hover === i
              ? 0.75
              : 0.42 + 0.08 * Math.sin(zeit.current * 1.3 + i);
      }
    }
    const gl = glanz.current;
    if (gl) {
      (gl.material as THREE.MeshBasicMaterial).color.lerp(
        akzentFarbe,
        1 - Math.exp(-Math.min(dt, 0.05) * 5),
      );
      gl.position.x = scheibenX(aktiv, n);
      (gl.material as THREE.MeshBasicMaterial).opacity =
        0.72 + 0.2 * Math.sin(zeit.current * 2.2);
    }
    // Energiestrahl: blitzt am Anfang des Wechsels auf und verglimmt
    const st = strahl.current;
    if (st) {
      const k = e > 0.001 && e < 0.6 ? Math.sin(Math.PI * (e / 0.6)) : 0;
      st.visible = k > 0.01;
      if (st.visible) {
        const xa = scheibenX(aktiv, n) * massstab;
        const ya = y - CRYPTEX.R * massstab;
        const yb = -0.06;
        const laenge = Math.hypot(xa, ya - yb);
        st.rotation.set(0, 0, Math.atan2(-xa, ya - yb));
        // wächst von oben nach unten, wird dabei schmaler
        const wachs = glatt(e / 0.3);
        st.scale.set(0.16 * (1.2 - wachs * 0.6), laenge * wachs, 1);
        st.position.y = ya + ((yb - ya) * wachs) / 2;
        st.position.x = xa * (1 - wachs / 2);
        st.position.z = 0.05;
        (st.material as THREE.MeshBasicMaterial).opacity = k;
      }
    }
    // gelöste Scheibe: gleitet nach unten, kippt um 90°, weitet sich zur Bahn
    const f = flieger.current;
    if (f) {
      f.visible = e > 0.001 && e < 0.999;
      if (f.visible) {
        tmp.a.set(scheibenX(aktiv, n) * massstab, y, 0);
        tmp.b.set(0, -0.06, 0);
        f.position.lerpVectors(tmp.a, tmp.b, glatt(e / 0.55));
        f.rotation.set(
          0,
          DREH_BASIS,
          (-Math.PI / 2) * (1 - glatt((e - 0.12) / 0.5)),
          "ZXY",
        );
        const k = glatt((e - 0.35) / 0.55);
        const weit = zielRadius / CRYPTEX.R;
        const m0 = massstab;
        f.scale.set(
          m0 + (weit - m0) * k,
          m0 + (0.05 - m0) * k,
          m0 + (weit * ARM_E - m0) * k,
        );
        const mats = f.material as THREE.MeshBasicMaterial[];
        mats[0].opacity = 1 - glatt((e - 0.62) / 0.36);
        mats[1].opacity = mats[2].opacity = 1 - glatt((e - 0.3) / 0.3);
      }
    }
  });

  const kappenX = breite / 2 - CRYPTEX.spitze - CRYPTEX.kappe / 2;
  return (
    <group>
      <group position={[0, y, 0]} scale={massstab}>
        {/* Endkappen: sechseckige Kappe mit Lichtkanten, Stirnseite mit leuchtendem Kern */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * kappenX, 0, 0]}>
            <mesh
              rotation={[0, 0, Math.PI / 2]}
              material={[gestell.kappe, gestell.boden, gestell.boden]}
            >
              <cylinderGeometry
                args={[CRYPTEX.R * 1.1, CRYPTEX.R * 1.1, CRYPTEX.kappe, SEITEN]}
              />
              <lineSegments geometry={kanten.kappe} material={gestell.fuge} />
            </mesh>
            {/* kurzer Stutzen statt Spitze, vorne ein Lichtkern */}
            <mesh
              position={[s * (CRYPTEX.kappe / 2 + CRYPTEX.spitze * 0.25), 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={gestell.spitze}
            >
              <cylinderGeometry
                args={[
                  CRYPTEX.R * 0.55,
                  CRYPTEX.R * 0.8,
                  CRYPTEX.spitze * 0.5,
                  SEITEN,
                ]}
              />
            </mesh>
            <mesh
              position={[s * (CRYPTEX.kappe / 2 + CRYPTEX.spitze * 0.51), 0, 0]}
              rotation={[0, (s * Math.PI) / 2, 0]}
              material={gestell.kern}
            >
              <circleGeometry args={[CRYPTEX.R * 0.32, SEITEN]} />
            </mesh>
          </group>
        ))}
        {/* Lichtfahrt über alle Scheiben (leicht schräg wie ein Glanzlicht) */}
        <mesh
          ref={streif}
          material={streifMat}
          position={[0, 0, CRYPTEX.R * 1.2]}
          rotation={[0, 0, -0.32]}
          scale={[0.9, CRYPTEX.R * 2.9, 1]}
          visible={false}
          renderOrder={6}
        >
          <planeGeometry />
        </mesh>
        {/* Lichtschein um die gewählte Scheibe */}
        <mesh
          ref={glanz}
          rotation={[0, 0, -Math.PI / 2]}
          material={gestell.glanz}
        >
          <cylinderGeometry
            args={[
              CRYPTEX.R * 1.12,
              CRYPTEX.R * 1.12,
              CRYPTEX.B * 1.08,
              SEITEN,
              1,
              true,
            ]}
          />
        </mesh>
        {ringe.map((r, i) => (
          <mesh
            key={r.id}
            position={[scheibenX(i, n), 0, 0]}
            ref={(m) => {
              scheiben.current[i] = m;
            }}
            material={materialien[i]}
            onClick={(ev) => {
              ev.stopPropagation();
              if (istGezogen()) return;
              onWaehle(i);
            }}
            onPointerDown={() => onRunter?.()}
            onPointerOver={(ev) => {
              ev.stopPropagation();
              setHover(i);
            }}
            onPointerOut={() => setHover((h) => (h === i ? null : h))}
          >
            <cylinderGeometry
              args={[CRYPTEX.R, CRYPTEX.R, CRYPTEX.B, SEITEN, 1, false]}
            />
            <lineSegments
              geometry={kanten.scheibe}
              material={kantenMat[i]}
              raycast={() => null}
            />
          </mesh>
        ))}
      </group>
      <mesh ref={strahl} visible={false} renderOrder={5} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={strahlTex}
          color={akzent}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={flieger} material={fliegerMat} visible={false} renderOrder={4}>
        <cylinderGeometry
          args={[CRYPTEX.R, CRYPTEX.R, CRYPTEX.B, SEITEN, 1, false]}
        />
      </mesh>
    </group>
  );
}
