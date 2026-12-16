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

/** Drei Beschriftungsfelder rund um den Mantel: die sichtbare Vorderseite zeigt genau eins. */
const FELDER = 3;
/** Drehung um die eigene Achse, damit ein Feld genau nach vorn zeigt. */
const DREH_BASIS = -Math.PI / FELDER;

type Zeichner = (g: CanvasRenderingContext2D) => void;

/** Einfache Gravur-Symbole je Kategorie (Strichzeichnungen, 100 × 100 um 0,0). */
const SYMBOLE: Record<string, Zeichner> = {
  bekleidung: (g) => {
    g.beginPath();
    g.moveTo(-18, -40);
    g.quadraticCurveTo(0, -26, 18, -40);
    g.lineTo(46, -26);
    g.lineTo(36, -2);
    g.lineTo(26, -8);
    g.lineTo(26, 40);
    g.lineTo(-26, 40);
    g.lineTo(-26, -8);
    g.lineTo(-36, -2);
    g.lineTo(-46, -26);
    g.closePath();
    g.fill();
  },
  taschen: (g) => {
    g.fillRect(-36, -12, 72, 52);
    g.lineWidth = 7;
    g.beginPath();
    g.arc(0, -12, 20, Math.PI, 0);
    g.stroke();
  },
  wohnen: (g) => {
    g.beginPath();
    g.moveTo(0, -42);
    g.lineTo(44, -4);
    g.lineTo(32, -4);
    g.lineTo(32, 40);
    g.lineTo(8, 40);
    g.lineTo(8, 16);
    g.lineTo(-8, 16);
    g.lineTo(-8, 40);
    g.lineTo(-32, 40);
    g.lineTo(-32, -4);
    g.lineTo(-44, -4);
    g.closePath();
    g.fill();
  },
  geschenke: (g) => {
    g.fillRect(-36, -10, 72, 50);
    g.fillRect(-40, -24, 80, 14);
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(-12, -32, 12, 8, -0.4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.ellipse(12, -32, 12, 8, 0.4, 0, Math.PI * 2);
    g.stroke();
  },
  tassen: (g) => {
    g.fillRect(-34, -18, 52, 50);
    g.lineWidth = 8;
    g.beginPath();
    g.arc(18, 6, 14, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.lineWidth = 4;
    for (const x of [-22, -8, 6]) {
      g.beginPath();
      g.moveTo(x, -26);
      g.quadraticCurveTo(x + 6, -34, x, -42);
      g.stroke();
    }
  },
  caps: (g) => {
    g.beginPath();
    g.arc(-4, 8, 36, Math.PI, 0);
    g.closePath();
    g.fill();
    g.beginPath();
    g.ellipse(30, 10, 24, 7, 0, 0, Math.PI * 2);
    g.fill();
  },
  teller: (g) => {
    g.lineWidth = 6;
    g.beginPath();
    g.arc(0, 0, 32, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 20, 0, Math.PI * 2);
    g.stroke();
    g.fillRect(-48, -30, 5, 62);
    g.fillRect(43, -30, 5, 62);
  },
  stifte: (g) => {
    g.save();
    g.rotate(Math.PI / 4);
    g.fillRect(-8, -44, 16, 64);
    g.beginPath();
    g.moveTo(-8, 22);
    g.lineTo(8, 22);
    g.lineTo(0, 44);
    g.closePath();
    g.fill();
    g.restore();
  },
};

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
const kurzname = (r: GalaxieRing) => r.kurz ?? KURZ[r.slug] ?? r.name;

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
  // Grund: Pergament in der Mitte, Messingkanten an beiden Seiten
  const grund = g.createLinearGradient(0, 0, 0, H);
  grund.addColorStop(0, "#5b3f12");
  grund.addColorStop(0.06, "#e6c06a");
  grund.addColorStop(0.11, "#8a6420");
  grund.addColorStop(0.16, "#e9d3a0");
  grund.addColorStop(0.5, "#f3e2b8");
  grund.addColorStop(0.84, "#e9d3a0");
  grund.addColorStop(0.89, "#8a6420");
  grund.addColorStop(0.94, "#e6c06a");
  grund.addColorStop(1, "#5b3f12");
  g.fillStyle = grund;
  g.fillRect(0, 0, W, H);
  const feld = W / FELDER;
  for (let k = 0; k < FELDER; k++) {
    // Trennfuge zwischen den Feldern
    g.fillStyle = "rgba(90, 60, 18, 0.55)";
    g.fillRect(k * feld - 3, H * 0.12, 6, H * 0.76);
    g.save();
    g.translate(k * feld + feld / 2, H / 2);
    g.rotate(-Math.PI / 2);
    // lokal: x = Bildschirm rechts (Breite H), y = Bildschirm unten (Höhe feld)
    const b = NAME_BREITE;
    g.fillStyle = "#3b2508";
    g.strokeStyle = "#3b2508";
    if (kompakt) {
      g.save();
      g.translate(0, -feld * 0.12);
      g.scale(2.6, 2.6);
      (SYMBOLE[ring.slug] ?? SYMBOLE.geschenke)(g);
      g.restore();
      g.font = `700 150px Georgia, "Times New Roman", serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(ring.anzahl), 0, feld * 0.25);
      g.restore();
      continue;
    }
    g.save();
    g.translate(0, -feld * 0.27);
    g.scale(1.25, 1.25);
    (SYMBOLE[ring.slug] ?? SYMBOLE.geschenke)(g);
    g.restore();
    const { zeilen, px } = namensZeilen(g, kurzname(ring), b, schrift);
    g.font = `700 ${px}px Georgia, "Times New Roman", serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const zh = px * 1.1;
    const y0 = -feld * 0.04 - ((zeilen.length - 1) * zh) / 2;
    zeilen.forEach((z, i) => g.fillText(z.replace(" ", " "), 0, y0 + i * zh));
    // Linie, Anzahl, „Produkte“
    g.fillRect(-b * 0.36, feld * 0.14, b * 0.72, 4);
    g.font = `700 84px Georgia, "Times New Roman", serif`;
    g.fillText(String(ring.anzahl), 0, feld * 0.24);
    g.font = `400 50px Georgia, "Times New Roman", serif`;
    g.fillText(ring.anzahl === 1 ? "Produkt" : "Produkte", 0, feld * 0.34);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Endkappe: dunkles Messing mit Ranken (Gravur). */
function kappenTextur(): THREE.CanvasTexture {
  const W = 1024;
  const H = 160;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const grund = g.createLinearGradient(0, 0, 0, H);
  grund.addColorStop(0, "#3a2a0e");
  grund.addColorStop(0.15, "#c99d45");
  grund.addColorStop(0.3, "#5a4214");
  grund.addColorStop(0.7, "#5a4214");
  grund.addColorStop(0.85, "#c99d45");
  grund.addColorStop(1, "#3a2a0e");
  g.fillStyle = grund;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#e8c470";
  g.lineWidth = 4;
  const n = 8;
  for (let k = 0; k < n; k++) {
    const x = (k + 0.5) * (W / n);
    g.beginPath();
    for (let a = 0; a < Math.PI * 3; a += 0.2) {
      const r = 4 + a * 7;
      const px = x + Math.cos(a) * r * 0.9;
      const py = H / 2 + Math.sin(a) * r * 0.9;
      if (a === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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
        new THREE.MeshBasicMaterial({ color: "#7a5a1e" }),
        new THREE.MeshBasicMaterial({ color: "#7a5a1e" }),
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
      boden: new THREE.MeshBasicMaterial({ color: "#4a3510" }),
      spitze: new THREE.MeshBasicMaterial({ color: "#b8913f" }),
      fuge: new THREE.MeshBasicMaterial({ color: "#f0cf78" }),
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
      mats[0].color.setScalar(i === aktiv ? 1 : hover === i ? 0.86 : 0.56);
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
        {/* Endkappen mit Gravur und Spitze */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * kappenX, 0, 0]}>
            <mesh
              rotation={[0, 0, Math.PI / 2]}
              material={[gestell.kappe, gestell.boden, gestell.boden]}
            >
              <cylinderGeometry
                args={[CRYPTEX.R * 1.1, CRYPTEX.R * 1.1, CRYPTEX.kappe, 48]}
              />
            </mesh>
            {[-1, 1].map((r) => (
              <mesh
                key={r}
                position={[(r * CRYPTEX.kappe) / 2, 0, 0]}
                rotation={[0, Math.PI / 2, 0]}
                material={gestell.fuge}
              >
                <torusGeometry args={[CRYPTEX.R * 1.1, 0.035, 8, 64]} />
              </mesh>
            ))}
            <mesh
              position={[s * (CRYPTEX.kappe / 2 + CRYPTEX.spitze / 2), 0, 0]}
              rotation={[0, 0, (-s * Math.PI) / 2]}
              material={gestell.spitze}
            >
              <coneGeometry args={[CRYPTEX.R * 0.62, CRYPTEX.spitze, 4]} />
            </mesh>
          </group>
        ))}
        {/* goldene Fugen zwischen den Scheiben */}
        {Array.from({ length: n + 1 }, (_, k) => (
          <mesh
            key={`f${k}`}
            position={[(k - n / 2) * CRYPTEX.abstand, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={gestell.fuge}
          >
            <torusGeometry args={[CRYPTEX.R * 1.02, 0.03, 8, 64]} />
          </mesh>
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
              48,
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
              args={[CRYPTEX.R, CRYPTEX.R, CRYPTEX.B, 64, 1, false]}
            />
          </mesh>
        ))}
      </group>
      <mesh ref={flieger} material={fliegerMat} visible={false} renderOrder={4}>
        <cylinderGeometry
          args={[CRYPTEX.R, CRYPTEX.R, CRYPTEX.B, 64, 1, false]}
        />
      </mesh>
    </group>
  );
}
