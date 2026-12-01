"use client";

// Cryptex (Jonny 01.12.2026): ein waagerechter Cryptex, eine Scheibe je Kategorie, das Logo
// (Sonne) sitzt in der Mitte. Beim Öffnen kippt die gewählte Scheibe um 90° von senkrecht
// auf waagerecht und weitet sich zur Umlaufbahn der Produkte. `fortschrittRef` (0 zu, 1 offen)
// liefert die Szene; hier wird nur gezeichnet, ohne React-Updates je Bild.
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
  R: 0.9,
  /** Scheibenbreite entlang der Achse */
  B: 0.42,
  /** Mittenabstand zweier Scheiben */
  abstand: 0.47,
  /** Freiraum in der Mitte für das Logo */
  luecke: 1.5,
  /** Breite einer Endkappe */
  kappe: 0.28,
};

/** x-Lage der Scheibe i: links und rechts je die Hälfte, die Mitte bleibt für das Logo frei. */
export function scheibenX(i: number, n: number): number {
  const links = Math.ceil(n / 2);
  const j = i < links ? i - links : i - links + 1;
  return (
    Math.sign(j) * (CRYPTEX.luecke / 2 + (Math.abs(j) - 0.5) * CRYPTEX.abstand)
  );
}

/** Gesamtbreite inklusive Endkappen. */
export function cryptexBreite(n: number): number {
  const links = Math.ceil(n / 2);
  const rechts = n - links;
  const seite = Math.max(links, rechts);
  return (
    2 * (CRYPTEX.luecke / 2 + seite * CRYPTEX.abstand + CRYPTEX.kappe) + 0.5
  );
}

/** Buchstaben im Cryptex-Raster: Nummer, Stern, Buchstaben der Kategorie, wiederholt. */
function zeichenFolge(name: string, nr: number, zellen: number): string[] {
  const buchstaben = name
    .toUpperCase()
    .replace(/[^A-ZÄÖÜ]/g, "")
    .split("");
  const grund = [String(nr).padStart(2, "0"), "✦", ...buchstaben, "·"];
  const out: string[] = [];
  while (out.length < zellen) out.push(grund[out.length % grund.length]);
  return out;
}

/** Mantel einer Scheibe: Messingband mit Zellen; jedes Zeichen steht aufrecht, wenn die
 *  Scheibe waagerecht im Cryptex liegt (u läuft auf dem Bildschirm nach unten). */
function mantelTextur(name: string, nr: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 160;
  const zellen = 24;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#4a3612");
  grad.addColorStop(0.07, "#f0cf78");
  grad.addColorStop(0.13, "#6e5019");
  grad.addColorStop(0.5, "#1f160a");
  grad.addColorStop(0.87, "#6e5019");
  grad.addColorStop(0.93, "#f0cf78");
  grad.addColorStop(1, "#4a3612");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const zw = W / zellen;
  g.strokeStyle = "rgba(240, 207, 120, 0.55)";
  g.lineWidth = 3;
  const folge = zeichenFolge(name, nr, zellen);
  for (let k = 0; k < zellen; k++) {
    const x = k * zw;
    g.beginPath();
    g.moveTo(x, H * 0.16);
    g.lineTo(x, H * 0.84);
    g.stroke();
    g.save();
    g.translate(x + zw / 2, H / 2);
    g.rotate(-Math.PI / 2);
    const z = folge[k];
    g.font = `600 ${z.length > 1 ? 50 : 62}px Georgia, "Times New Roman", serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#f6dc8f";
    g.shadowColor = "rgba(0,0,0,0.7)";
    g.shadowBlur = 6;
    g.fillText(z, 0, 2);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const glatt = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

export function Cryptex({
  ringe,
  aktiv,
  fortschrittRef,
  bewegt,
  zielRadius,
  onOeffne,
  istGezogen,
}: {
  ringe: GalaxieRing[];
  aktiv: number;
  /** 0 = geschlossen, 1 = Scheibe ist Umlaufbahn (bereits geglättet) */
  fortschrittRef: MutableRefObject<number>;
  bewegt: boolean;
  /** Radius der Umlaufbahn, auf den die Scheibe wächst */
  zielRadius: number;
  onOeffne: (ring: number) => void;
  /** true, solange der Nutzer zieht: dann ist das Loslassen kein Klick */
  istGezogen: () => boolean;
}) {
  const n = ringe.length;
  const breite = cryptexBreite(n);
  const invalidate = useThree((s) => s.invalidate);
  const [hover, setHover] = useState<number | null>(null);
  const scheiben = useRef<(THREE.Mesh | null)[]>([]);
  const gestell = useRef<THREE.Group>(null);
  const spin = useRef(0);

  const texturen = useMemo(
    () => ringe.map((r, i) => mantelTextur(r.name, i + 1)),
    [ringe],
  );
  const materialien = useMemo(
    () =>
      texturen.map((map) => [
        new THREE.MeshBasicMaterial({ map, transparent: true }),
        new THREE.MeshBasicMaterial({ color: "#5a4216", transparent: true }),
        new THREE.MeshBasicMaterial({ color: "#5a4216", transparent: true }),
      ]),
    [texturen],
  );
  const gestellMat = useMemo(
    () => ({
      gold: new THREE.MeshBasicMaterial({
        color: "#b8913f",
        transparent: true,
      }),
      dunkel: new THREE.MeshBasicMaterial({
        color: "#5c4419",
        transparent: true,
      }),
      hell: new THREE.MeshBasicMaterial({
        color: "#f0cf78",
        transparent: true,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      texturen.forEach((t) => t.dispose());
      materialien.flat().forEach((m) => m.dispose());
    },
    [texturen, materialien],
  );
  useEffect(
    () => () => Object.values(gestellMat).forEach((m) => m.dispose()),
    [gestellMat],
  );
  useEffect(() => {
    document.body.style.cursor = hover === null ? "" : "pointer";
    invalidate();
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover, invalidate]);

  const tmp = useMemo(
    () => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }),
    [],
  );

  useFrame((_, dt) => {
    const e = fortschrittRef.current;
    if (bewegt && e < 0.02) spin.current += Math.min(dt, 0.05) * 0.35;
    // Gestell und übrige Scheiben treten zurück, sobald sich eine Scheibe löst
    const rest = 1 - glatt(e / 0.55);
    if (gestell.current) {
      gestell.current.visible = rest > 0.01;
      for (const m of Object.values(gestellMat)) m.opacity = rest;
    }
    for (let i = 0; i < n; i++) {
      const m = scheiben.current[i];
      if (!m) continue;
      // Materialien über das Mesh, nicht über den Memo-Wert (React-Regel)
      const mats = m.material as THREE.MeshBasicMaterial[];
      const richtung = i % 2 ? -1 : 1;
      const grundDreh = spin.current * richtung * (0.6 + (i % 3) * 0.2);
      if (i !== aktiv) {
        m.visible = rest > 0.01;
        m.position.set(scheibenX(i, n), 0, 0);
        m.rotation.set(grundDreh, 0, -Math.PI / 2, "ZXY");
        m.scale.setScalar(0.85 + rest * 0.15);
        const hell = hover === i ? 1 : 0.78;
        mats[0].color.setScalar(hell);
        for (const mat of mats) mat.opacity = rest;
        continue;
      }
      // gewählte Scheibe: von ihrem Platz in die Mitte, 90° kippen, zur Bahn weiten
      m.visible = true;
      const k = glatt((e - 0.1) / 0.75);
      tmp.a.set(scheibenX(i, n), 0, 0);
      tmp.b.set(0, -0.06, 0);
      m.position.lerpVectors(tmp.a, tmp.b, glatt(e / 0.6));
      // Kippen: Achse von x (senkrechte Scheibe) nach y (liegende Scheibe)
      m.rotation.set(
        grundDreh * (1 - e),
        0,
        (-Math.PI / 2) * (1 - glatt(e / 0.7)),
        "ZXY",
      );
      const weit = zielRadius / CRYPTEX.R;
      const s = 1 + (weit - 1) * k;
      m.scale.set(s, 1 + (0.12 - 1) * k, 1 + (weit * ARM_E - 1) * k);
      mats[0].color.setScalar(e > 0 ? 1 : hover === i ? 1 : 0.95);
      // als Bahn bleibt nur ein leiser goldener Saum
      const deck = 1 - glatt((e - 0.55) / 0.4) * 0.72;
      mats[0].opacity = deck;
      mats[1].opacity = mats[2].opacity = 1 - glatt((e - 0.4) / 0.3);
    }
  });

  return (
    <group>
      <group ref={gestell}>
        {/* Achse */}
        <mesh rotation={[0, 0, Math.PI / 2]} material={gestellMat.dunkel}>
          <cylinderGeometry args={[0.16, 0.16, breite - 0.3, 24]} />
        </mesh>
        {/* Endkappen mit Spitze */}
        {[-1, 1].map((s) => (
          <group
            key={s}
            position={[s * (breite / 2 - 0.25 - CRYPTEX.kappe / 2), 0, 0]}
          >
            <mesh rotation={[0, 0, Math.PI / 2]} material={gestellMat.gold}>
              <cylinderGeometry
                args={[CRYPTEX.R * 1.12, CRYPTEX.R * 1.12, CRYPTEX.kappe, 48]}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} material={gestellMat.hell}>
              <torusGeometry args={[CRYPTEX.R * 1.12, 0.03, 8, 64]} />
            </mesh>
            <mesh
              position={[s * (CRYPTEX.kappe / 2 + 0.17), 0, 0]}
              rotation={[0, 0, (-s * Math.PI) / 2]}
              material={gestellMat.dunkel}
            >
              <coneGeometry args={[0.42, 0.34, 32]} />
            </mesh>
          </group>
        ))}
        {/* Fassung um das Logo */}
        {[-1, 1].map((s) => (
          <mesh
            key={`f${s}`}
            position={[s * (CRYPTEX.luecke / 2 - 0.04), 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={gestellMat.hell}
          >
            <torusGeometry args={[CRYPTEX.R * 1.04, 0.035, 8, 64]} />
          </mesh>
        ))}
      </group>
      {ringe.map((r, i) => (
        <mesh
          key={r.id}
          ref={(m) => {
            scheiben.current[i] = m;
          }}
          material={materialien[i]}
          userData={{ scheibe: i }}
          onClick={(ev) => {
            ev.stopPropagation();
            if (istGezogen() || fortschrittRef.current > 0.05) return;
            onOeffne(i);
          }}
          onPointerOver={(ev) => {
            ev.stopPropagation();
            if (fortschrittRef.current < 0.05) setHover(i);
          }}
          onPointerOut={() => setHover((h) => (h === i ? null : h))}
        >
          <cylinderGeometry
            args={[CRYPTEX.R, CRYPTEX.R, CRYPTEX.B, 64, 1, false]}
          />
        </mesh>
      ))}
    </group>
  );
}
