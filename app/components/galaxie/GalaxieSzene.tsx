"use client";

// 3D-Teil der Produkt-Galaxie: Logo als Sonne, Kategorien als goldene Umlaufbahnen,
// Produkte als Medaillons auf Podesten. Positionen werden pro Bild in useFrame gesetzt
// (keine React-Updates je Frame). Inaktive Bahnen kreisen langsam von selbst, außer bei
// „Bewegung reduzieren“, schwacher Grafik oder wenn die Galaxie nicht sichtbar ist.
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, Line, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { GalaxieRing } from "@/lib/catalog/galaxie";

/** Ellipsen-Stauchung (Blick schräg von oben) */
const E = 0.4;
/** Gold bleibt unter dem Himmel: hinten fast weg, vorn nur ein ruhiger Saum. */
const GOLD = new THREE.Color("#c6a15a");
const GOLD_LEISE = new THREE.Color("#6d5428");
const PODEST_HINTEN = new THREE.Color("#3a2c14");
const PODEST_VORN = new THREE.Color("#a6843c");
/** Eigendrehung inaktiver Bahnen (rad/s), abwechselnde Richtung */
const AUTO = 0.06;

export interface SzeneProps {
  ringe: GalaxieRing[];
  aktiv: number;
  drehung: number[];
  einzeln: boolean;
  maxProRing: number;
  /** Galaxie im sichtbaren Bereich (sonst keine Eigendrehung) */
  sichtbar: boolean;
  onWaehle: (ring: number, produkt: number) => void;
}

/** Bahnradius je Ring */
export function radius(i: number, einzeln: boolean): number {
  return einzeln ? 5 : 2.2 + i * 0.58;
}

function weicheTextur(stops: [number, string][]) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [p, col] of stops) r.addColorStop(p, col);
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Kamera-Abstand per Halbierung: kleinster Abstand, bei dem Ringränder, Logo und vorderstes
 *  Podest mit Rand ins Bild passen → die Galaxie füllt jede Bühnengröße möglichst groß. */
function KameraPassung({ rMax, einzeln }: { rMax: number; einzeln: boolean }) {
  const { size, invalidate, get } = useThree();
  useEffect(() => {
    // Kamera im Effekt holen (nicht den Hook-Rückgabewert verändern); Seitenverhältnis setzt R3F
    const cam = get().camera as THREE.PerspectiveCamera;
    const logoOben = (einzeln ? 1.35 : 1.55) + (einzeln ? 0.62 : 0.78) * 1.45;
    const vorneMedaillon = einzeln ? 1.3 : 0.95; // Medaillon steht über dem Podest
    const punkte = [
      // seitlich Platz für die Medaillons an den Ringenden (Kategorieseite: größere Medaillons)
      new THREE.Vector3(-rMax * (einzeln ? 1.22 : 1.08), 0.5, 0),
      new THREE.Vector3(rMax * (einzeln ? 1.22 : 1.08), 0.5, 0),
      new THREE.Vector3(0, logoOben, 0),
      new THREE.Vector3(0, -0.15, rMax * E * 1.1),
      new THREE.Vector3(0, vorneMedaillon, rMax * E),
      new THREE.Vector3(0, 0, -rMax * E),
    ];
    const ziel = new THREE.Vector3(0, einzeln ? 0.5 : 0.65, 0);
    const passt = (d: number) => {
      cam.position.set(0, d * 0.42, d * 0.91);
      cam.lookAt(ziel);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      return punkte.every((p) => {
        const v = p.clone().project(cam);
        return Math.abs(v.x) <= 0.92 && v.y <= 0.9 && v.y >= -0.9;
      });
    };
    let lo = 2;
    let hi = 80;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if (passt(mid)) hi = mid;
      else lo = mid;
    }
    passt(hi);
    invalidate();
  }, [get, size.width, size.height, rMax, einzeln, invalidate]);
  return null;
}

function Sonne({ gross }: { gross: boolean }) {
  // Farbraum im Lade-Callback setzen (Texturen beim Rendern nicht verändern)
  const logo = useTexture("/logo-galaxie.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
  });
  const glow = useMemo(
    () =>
      weicheTextur([
        [0, "rgba(255,214,150,0.42)"],
        [0.32, "rgba(196,150,60,0.12)"],
        [0.62, "rgba(160,110,40,0.03)"],
        [1, "rgba(160,110,40,0)"],
      ]),
    [],
  );
  const s = gross ? 0.62 : 0.5;
  return (
    <Billboard position={[0, gross ? 1.35 : 1.2, 0]} renderOrder={1}>
      <mesh scale={[3.1 * s, 3.1 * s, 1]} renderOrder={1}>
        <planeGeometry />
        <meshBasicMaterial map={glow} transparent depthWrite={false} />
      </mesh>
      <mesh
        position={[0, 0, 0.01]}
        scale={[2.15 * s, 2.15 * s, 1]}
        renderOrder={1}
      >
        <planeGeometry />
        <meshBasicMaterial map={logo} transparent depthWrite={false} />
      </mesh>
    </Billboard>
  );
}

function Bahn({ r, hell }: { r: number; hell: boolean }) {
  const { punkte, farben } = useMemo(() => {
    const p: [number, number, number][] = [];
    const c: [number, number, number][] = [];
    const gold = hell ? GOLD : GOLD_LEISE;
    for (let k = 0; k <= 160; k++) {
      const a = (k / 160) * Math.PI * 2;
      const z = Math.sin(a) * r * E;
      p.push([Math.cos(a) * r, 0, z]);
      const t = (z / (r * E) + 1) / 2;
      const licht = hell ? 0.1 + t * t * 0.28 : 0.04 + t * 0.08;
      c.push([gold.r * licht, gold.g * licht, gold.b * licht]);
    }
    return { punkte: p, farben: c };
  }, [r, hell]);
  return (
    <Line
      points={punkte}
      vertexColors={farben}
      color="#ffffff"
      lineWidth={hell ? 1.25 : 1}
      transparent
    />
  );
}

function Medaillon({
  url,
  hell,
  onClick,
  gruppe,
}: {
  url: string;
  hell: boolean;
  onClick: () => void;
  gruppe: (g: THREE.Group | null) => void;
}) {
  const tex = useTexture(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  });
  return (
    <group ref={gruppe}>
      {/* goldenes Podest */}
      <mesh
        position={[0, -0.03, 0]}
        scale={[0.62, 1, 0.62 * E * 1.7]}
        userData={{ rolle: "podest" }}
      >
        <cylinderGeometry args={[1, 1, 0.05, 48]} />
        <meshBasicMaterial color="#3a2c14" transparent opacity={0.2} />
      </mesh>
      <Billboard position={[0, 0.56, 0]}>
        <mesh position={[0, 0, -0.02]} userData={{ rolle: "muenze" }}>
          <circleGeometry args={[0.58, 48]} />
          <meshBasicMaterial color="#120e0a" transparent opacity={0.82} />
        </mesh>
        <mesh
          userData={{ rolle: "bild" }}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
        >
          <planeGeometry />
          <meshBasicMaterial
            map={tex}
            transparent
            toneMapped={false}
            color={hell ? "#ffffff" : "#9a917f"}
          />
        </mesh>
      </Billboard>
    </group>
  );
}

/** Lichtkranz unter dem Produkt vorne auf der aktiven Bahn */
function Kranz({ r, einzeln }: { r: number; einzeln: boolean }) {
  const tex = useMemo(
    () =>
      weicheTextur([
        [0, "rgba(212,175,55,0.22)"],
        [0.42, "rgba(180,140,50,0.06)"],
        [1, "rgba(180,140,50,0)"],
      ]),
    [],
  );
  const g = einzeln ? 2.4 : 1.6;
  return (
    <mesh
      position={[0, -0.02, r * E]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[g, g * 0.55, 1]}
    >
      <planeGeometry />
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  );
}

function Ring({
  ring,
  index,
  hell,
  einzeln,
  drehung,
  maxProRing,
  bewegt,
  onWaehle,
}: {
  ring: GalaxieRing;
  index: number;
  hell: boolean;
  einzeln: boolean;
  drehung: number;
  maxProRing: number;
  bewegt: boolean;
  onWaehle: (ring: number, produkt: number) => void;
}) {
  const r = radius(einzeln ? 0 : index, einzeln);
  const liste = ring.produkte.slice(0, maxProRing);
  const n = liste.length;
  const gruppen = useRef<(THREE.Group | null)[]>([]);
  const auto = useRef(0);
  const richtung = index % 2 ? -1 : 1;

  useFrame((_, dt) => {
    if (bewegt && !hell) auto.current += Math.min(dt, 0.05) * AUTO * richtung;
    const dichte = Math.min(1, 16 / n);
    for (let k = 0; k < n; k++) {
      const g = gruppen.current[k];
      if (!g) continue;
      const a = (k / n) * Math.PI * 2 + drehung + auto.current;
      const z = Math.sin(a) * r * E;
      g.position.set(Math.cos(a) * r, 0, z);
      const vorne = (z / (r * E) + 1) / 2; // 0 hinten … 1 vorne
      const nah = vorne * vorne;
      const s = einzeln
        ? (0.5 + nah * 0.95) * dichte
        : hell
          ? 0.28 + nah * 0.78
          : 0.18 + vorne * 0.16;
      g.scale.setScalar(s);
      // Nur das vorderste Stück liegt vor dem Logo. Der Rest bleibt in der Bahn.
      const ordnung = vorne > 0.82 ? 3 : 0;
      let podest: THREE.Mesh | undefined;
      let muenze: THREE.Mesh | undefined;
      let bild: THREE.Mesh | undefined;
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.userData.rolle === "podest") podest = m;
        else if (m.userData.rolle === "muenze") muenze = m;
        else if (m.userData.rolle === "bild") bild = m;
      });
      const podMat = podest?.material as THREE.MeshBasicMaterial | undefined;
      const muenzMat = muenze?.material as THREE.MeshBasicMaterial | undefined;
      const bildMat = bild?.material as THREE.MeshBasicMaterial | undefined;
      if (podest) podest.renderOrder = ordnung;
      if (muenze) muenze.renderOrder = ordnung;
      if (bild) bild.renderOrder = ordnung;
      if (podMat) {
        podMat.color
          .copy(PODEST_HINTEN)
          .lerp(PODEST_VORN, hell ? nah : vorne * 0.25);
        podMat.opacity = hell ? 0.14 + nah * 0.28 : 0.06 + vorne * 0.06;
      }
      if (muenzMat) muenzMat.opacity = 0.35 + nah * 0.55;
      if (bildMat) {
        const o = hell ? 0.3 + nah * 0.7 : 0.14 + vorne * 0.18;
        bildMat.opacity = o;
        bildMat.transparent = true;
        bildMat.depthWrite = nah > 0.7;
        bildMat.color.setScalar(hell ? 0.78 + nah * 0.22 : 0.62);
      }
    }
  });

  return (
    <group>
      <Bahn r={r} hell={hell} />
      {hell && <Kranz r={r} einzeln={einzeln} />}
      {liste.map((p, k) => (
        <Medaillon
          key={p.sku}
          url={p.medaillon}
          hell={hell}
          gruppe={(g) => {
            gruppen.current[k] = g;
          }}
          onClick={() => onWaehle(index, k)}
        />
      ))}
    </group>
  );
}

/** Löst bei Zustandsänderungen ein neues Bild aus (frameloop "demand"). */
function Neuzeichnen({ dep }: { dep: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [dep, invalidate]);
  return null;
}

export default function GalaxieSzene(props: SzeneProps) {
  const { ringe, aktiv, drehung, einzeln, maxProRing, sichtbar, onWaehle } =
    props;
  const [schwach, setSchwach] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setRuhig(m.matches);
    set();
    m.addEventListener?.("change", set);
    return () => m.removeEventListener?.("change", set);
  }, []);
  const bewegt = sichtbar && !schwach && !ruhig && !einzeln;
  const anzahl = einzeln ? 1 : ringe.length;
  const rMax = radius(einzeln ? 0 : anzahl - 1, einzeln);

  return (
    <div style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <Canvas
        frameloop={bewegt ? "always" : "demand"}
        dpr={schwach ? 1 : [1, 1.75]}
        camera={{ position: [0, 5, 11], fov: 40 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          try {
            const ctx = gl.getContext();
            const ext = ctx.getExtension("WEBGL_debug_renderer_info");
            const name = String(
              ext
                ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)
                : ctx.getParameter(ctx.RENDERER),
            );
            setSchwach(/swiftshader|llvmpipe|software|softpipe/i.test(name));
          } catch {
            /* unbekannt → normal */
          }
        }}
        style={{ background: "transparent" }}
      >
        <KameraPassung rMax={rMax} einzeln={einzeln} />
        <Stars
          radius={70}
          depth={40}
          count={schwach ? 900 : 2200}
          factor={3}
          saturation={0}
          fade
          speed={0}
        />
        <Suspense fallback={null}>
          <Sonne gross={!einzeln} />
          {ringe.map((ring, i) =>
            einzeln && i !== aktiv ? null : (
              <Ring
                key={ring.id}
                ring={ring}
                index={einzeln ? 0 : i}
                hell={einzeln || i === aktiv}
                einzeln={einzeln}
                drehung={drehung[i] ?? 0}
                maxProRing={maxProRing}
                bewegt={bewegt}
                onWaehle={(_, k) => onWaehle(i, k)}
              />
            ),
          )}
        </Suspense>
        <Neuzeichnen dep={[aktiv, drehung]} />
      </Canvas>
    </div>
  );
}
