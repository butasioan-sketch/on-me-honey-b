"use client";

// 3D-Teil der Produkt-Galaxie: Sonne als eigenes GLB, Kategorien auf offenen Armen,
// Produkte als Medaillons. Die Arme schließen sich nicht zum Kreis. Positionen setzt
// useFrame (keine React-Updates je Bild). Inaktive Arme wandern langsam, außer bei
// „Bewegung reduzieren“, schwacher Grafik oder wenn die Galaxie nicht sichtbar ist.
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, Line, Stars, useTexture } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as THREE from "three";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import {
  ARM_E,
  armLage,
  armMaxRadius,
  bahnPunkte,
  CRYPTEX_BAHN,
  kreisLage,
  kreisPunkte,
  kameraReise,
  kameraTakt,
  staubPunkte,
  type V3,
} from "@/lib/catalog/galaxie-arm";
import { CRYPTEX, Cryptex, cryptexBreite } from "./Cryptex";
import { akzentFuer, HONIG } from "@/lib/catalog/galaxie-farben";

/** Höhe der Cryptex-Achse über der Umlaufbahn */
const CRYPTEX_Y = 3.05;

/** Gold bleibt unter dem Himmel: hinten fast weg, vorn nur ein ruhiger Saum. */
const GOLD = new THREE.Color("#c6a15a");
const GOLD_LEISE = new THREE.Color("#6d5428");
const PODEST_HINTEN = new THREE.Color("#3a2c14");
const PODEST_VORN = new THREE.Color("#a6843c");
/** Eigendrehung inaktiver Bahnen (rad/s), abwechselnde Richtung */
const AUTO = 0.06;
const SONNE = {
  gesamt: { y: 1.1, scale: 0.82 },
  kategorie: { y: 0.85, scale: 0.65 },
};

export interface SzeneProps {
  ringe: GalaxieRing[];
  aktiv: number;
  /** Drehung je Ring (Ref: Ziehen/Animation ohne React-Re-Render) */
  drehung: React.MutableRefObject<number[]>;
  /** Die Szene meldet ihr invalidate, damit Drehungen aus dem Ref ein Bild auslösen */
  onZeichner: (f: (() => void) | null) => void;
  /** Nutzer hat die Bewegung angehalten (WCAG 2.2.2) */
  angehalten?: boolean;
  einzeln: boolean;
  maxProRing: number;
  /** Galaxie im sichtbaren Bereich (sonst keine Eigendrehung) */
  sichtbar: boolean;
  /** Wechselt, wenn ein anderes Produkt nach vorn kommt. Dann fliegt die Kamera. */
  reise: string;
  onWaehle: (ring: number, produkt: number) => void;
  /** Startseite: Cryptex. Geschlossen stehen die Kategorien als Scheiben, offen ist die
   *  gewählte Scheibe die Umlaufbahn ihrer Produkte. */
  cryptex?: {
    /** Klick auf eine Scheibe wählt ihre Kategorie */
    onScheibe: (ring: number) => void;
    istGezogen: () => boolean;
    /** Zug beginnt auf einer Scheibe (dreht dann nicht die Bahn) */
    onScheibeRunter: () => void;
  };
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

type KameraZiel = { pos: THREE.Vector3; look: THREE.Vector3 };

/** Kamera-Abstand per Halbierung: kleinster Abstand, bei dem Armränder, Sonne und vorderstes
 *  Podest mit Rand ins Bild passen. Das Ziel liegt im Ref, die Reise setzt die Kamera. */
function KameraPassung({
  rMax,
  einzeln,
  zielRef,
  cryptexB,
}: {
  rMax: number;
  einzeln: boolean;
  zielRef: MutableRefObject<KameraZiel | null>;
  /** Breite des geschlossenen Cryptex (dann wird er statt der Bahnen eingepasst) */
  cryptexB?: number;
}) {
  const { size, invalidate, get } = useThree();
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const sonne = einzeln ? SONNE.kategorie : SONNE.gesamt;
    const logoOben = sonne.y + sonne.scale * 1.35;
    const vorneMedaillon = einzeln ? 1.3 : 1.15;
    const R = CRYPTEX.R * 1.12;
    // Cryptex oben und Bahn darunter passen gemeinsam ins Bild
    const punkte = cryptexB
      ? [
          new THREE.Vector3(-cryptexB / 2, CRYPTEX_Y, 0),
          new THREE.Vector3(cryptexB / 2, CRYPTEX_Y, 0),
          new THREE.Vector3(0, CRYPTEX_Y + R, 0),
          new THREE.Vector3(-rMax * 1.18, 0.45, 0),
          new THREE.Vector3(rMax * 1.18, 0.45, 0),
          new THREE.Vector3(0, 1.25, rMax * ARM_E),
          new THREE.Vector3(0, -0.15, rMax * ARM_E),
        ]
      : [
          new THREE.Vector3(-rMax * (einzeln ? 1.22 : 1.02), 0.45, 0),
          new THREE.Vector3(rMax * (einzeln ? 1.22 : 1.02), 0.45, 0),
          new THREE.Vector3(0, logoOben, 0),
          new THREE.Vector3(0, vorneMedaillon, rMax * ARM_E),
          new THREE.Vector3(0, 0.15, -rMax * ARM_E),
        ];
    const look = cryptexB
      ? new THREE.Vector3(0, CRYPTEX_Y * 0.45, 0)
      : new THREE.Vector3(0, einzeln ? 0.5 : 0.65, 0);
    // Der Cryptex ist breit: horizontal höchstens ~38° Blickwinkel, sonst verzerren die
    // äußeren Scheiben. Die Bahnen behalten 40° senkrecht.
    const aspekt = size.width / Math.max(1, size.height);
    cam.fov = cryptexB
      ? Math.min(
          40,
          (2 * Math.atan(Math.tan((38 * Math.PI) / 360) / aspekt) * 180) /
            Math.PI,
        )
      : 40;
    cam.updateProjectionMatrix();
    const passt = (d: number) => {
      // Flach genug, dass die offenen Arme die breite Bühne füllen; den Cryptex leicht von oben.
      if (cryptexB) cam.position.set(0, d * 0.3, d * 0.96);
      else cam.position.set(0, d * 0.32, d * 0.95);
      cam.lookAt(look);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      return punkte.every((p) => {
        const v = p.clone().project(cam);
        return Math.abs(v.x) <= 0.9 && v.y <= 0.88 && v.y >= -0.88;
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
    zielRef.current = { pos: cam.position.clone(), look: look.clone() };
    invalidate();
  }, [
    get,
    size.width,
    size.height,
    rMax,
    einzeln,
    invalidate,
    zielRef,
    cryptexB,
  ]);
  return null;
}

/** Fliegt bei jedem neuen Produkt von der Seite auf die eingepasste Ansicht. */
function KameraReise({
  zielRef,
  reise,
  ruhig,
  takt,
}: {
  zielRef: MutableRefObject<KameraZiel | null>;
  reise: string;
  ruhig: boolean;
  /** Cryptex: Kamera schwingt im Takt der Entfaltung, Parallaxe zum Zeiger */
  takt?: {
    fortschrittRef: MutableRefObject<number>;
    richtungRef: MutableRefObject<number>;
    parallaxe: boolean;
  };
}) {
  const { camera, invalidate } = useThree();
  const e = useRef(1);
  const letzte = useRef("");
  const fitted = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const zeiger = useRef({ x: 0, y: 0 });
  useFrame((state, dt) => {
    const z = zielRef.current;
    if (!z) return;
    fitted.current.copy(z.pos);
    look.current.copy(z.look);
    if (reise !== letzte.current) {
      letzte.current = reise;
      e.current = ruhig ? 1 : 0;
    }
    if (!ruhig && e.current < 1) {
      // Zeit statt Bilder (14.12.2026): auf schwachen Rechnern (1–2 fps) dauerte der Anflug
      // mit dt ≤ 0,05 s sonst 20–40 s und die Bühne wirkte leer. 0,25 s fängt nur Tab-Pausen ab.
      e.current = Math.min(1, e.current + Math.min(dt, 0.25) / 2.05);
    }
    let p = kameraReise(
      v3(fitted.current),
      v3(look.current),
      ruhig ? 1 : e.current,
    );
    let weiter = e.current < 1;
    if (takt && !ruhig) {
      // Zeiger weich nachführen (nur Maus; Finger ziehen die Bahn)
      const zx = takt.parallaxe ? state.pointer.x : 0;
      const zy = takt.parallaxe ? state.pointer.y : 0;
      const k = 1 - Math.exp(-Math.min(dt, 0.05) * 4);
      zeiger.current.x += (zx - zeiger.current.x) * k;
      zeiger.current.y += (zy - zeiger.current.y) * k;
      const f = takt.fortschrittRef.current;
      p = kameraTakt(
        p,
        v3(look.current),
        f,
        takt.richtungRef.current,
        zeiger.current.x,
        zeiger.current.y,
      );
      weiter ||=
        f < 1 ||
        Math.abs(zx - zeiger.current.x) > 0.002 ||
        Math.abs(zy - zeiger.current.y) > 0.002;
    }
    camera.position.set(p.x, p.y, p.z);
    camera.lookAt(look.current);
    if (weiter) invalidate();
  });
  return null;
}

function v3(v: THREE.Vector3): V3 {
  return { x: v.x, y: v.y, z: v.z };
}

function Sonne({
  gross,
  ruhig,
  ohnePlaneten = false,
}: {
  gross: boolean;
  ruhig: boolean;
  /** Cryptex: nur Sonne und Logo, die Planeten liefen durch die Produkte */
  ohnePlaneten?: boolean;
}) {
  const [root, setRoot] = useState<THREE.Object3D | null>(null);
  const planeten = useRef<THREE.Object3D[]>([]);
  const dreh = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let live = true;
    const loader = new GLTFLoader();
    loader.load(
      "/models/sonne.glb",
      (gltf) => {
        if (!live) return;
        const list: THREE.Object3D[] = [];
        gltf.scene.traverse((o) => {
          if (!o.name.startsWith("Planet")) return;
          if (ohnePlaneten) {
            o.visible = false;
            return;
          }
          o.scale.multiplyScalar(1.65);
          o.userData.bahn = Math.hypot(o.position.x, o.position.z) || 1;
          o.userData.phase = list.length * 1.7;
          list.push(o);
        });
        planeten.current = list;
        setRoot(gltf.scene);
        invalidate();
        new THREE.TextureLoader().load(
          "/models/sonne.png",
          (tex) => {
            if (!live) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            const kern = gltf.scene.getObjectByName("Sonne") as
              | THREE.Mesh
              | undefined;
            const alt = kern?.material as THREE.Material | undefined;
            if (kern) {
              kern.material = new THREE.MeshBasicMaterial({
                map: tex,
                color: "#fff6df",
                toneMapped: false,
              });
              alt?.dispose();
            } else {
              tex.dispose();
            }
            invalidate();
          },
          undefined,
          (err) => console.error("Sonnen-Textur fehlt", err),
        );
      },
      undefined,
      (err) => console.error("Sonnen-Modell fehlt", err),
    );
    return () => {
      live = false;
    };
  }, [invalidate, ohnePlaneten]);
  const glow = useMemo(
    () =>
      weicheTextur([
        [0, "rgba(255,196,110,0.28)"],
        [0.28, "rgba(196,120,40,0.08)"],
        [0.6, "rgba(140,70,20,0.02)"],
        [1, "rgba(140,70,20,0)"],
      ]),
    [],
  );
  // einmal suchen, nicht in jedem Bild
  const kernRef = useRef<{ von: THREE.Object3D; kern?: THREE.Object3D } | null>(
    null,
  );
  useFrame((_, dt) => {
    if (ruhig || !root) return;
    dreh.current += Math.min(dt, 0.05) * 0.22;
    if (kernRef.current?.von !== root)
      kernRef.current = { von: root, kern: root.getObjectByName("Sonne") };
    const kern = kernRef.current.kern;
    if (kern) kern.rotation.y = dreh.current * 0.6;
    for (const p of planeten.current) {
      const a =
        dreh.current * (0.28 + (p.userData.phase as number) * 0.04) +
        (p.userData.phase as number);
      const r = p.userData.bahn as number;
      p.position.set(
        Math.cos(a) * r,
        Math.sin(a * 2) * 0.05,
        Math.sin(a) * r * 0.62,
      );
    }
  });
  const sonne = gross ? SONNE.gesamt : SONNE.kategorie;
  return (
    <group position={[0, sonne.y, 0]} scale={sonne.scale}>
      <Billboard>
        <mesh scale={[2.5, 2.5, 1]} position={[0, 0, -0.15]} renderOrder={1}>
          <planeGeometry />
          <meshBasicMaterial map={glow} transparent depthWrite={false} />
        </mesh>
      </Billboard>
      {root ? (
        <primitive object={root} />
      ) : (
        <mesh>
          <sphereGeometry args={[1, 32, 24]} />
          <meshBasicMaterial color="#ffb347" />
        </mesh>
      )}
    </group>
  );
}

function Bahn({
  ring,
  basis,
  hell,
  kreis = false,
  akzent,
}: {
  ring: number;
  basis: number;
  hell: boolean;
  kreis?: boolean;
  /** Kategorie-Akzent statt Gold (Cryptex) */
  akzent?: string;
}) {
  const { punkte, farben } = useMemo(() => {
    const p = kreis ? kreisPunkte(basis) : bahnPunkte(ring, basis);
    const gold = akzent ? new THREE.Color(akzent) : hell ? GOLD : GOLD_LEISE;
    const zMax = basis * ARM_E;
    const c = p.map((punkt) => {
      const t = Math.max(0, Math.min(1, (punkt[2] / zMax + 1) / 2));
      const licht = hell ? 0.42 + t * t * 0.58 : 0.05 + t * 0.06;
      return [gold.r * licht, gold.g * licht, gold.b * licht] as [
        number,
        number,
        number,
      ];
    });
    return { punkte: p, farben: c };
  }, [ring, basis, hell, kreis, akzent]);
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
        scale={[0.62, 1, 0.62 * ARM_E * 1.7]}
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
// Einmal je Seite: der Kranz wird bei jedem Kategoriewechsel neu aufgebaut
let kranzTextur: THREE.Texture | null = null;
function Kranz({
  r,
  einzeln,
  akzent,
}: {
  r: number;
  einzeln: boolean;
  akzent?: string;
}) {
  const tex = (kranzTextur ??= weicheTextur([
    [0, "rgba(212,175,55,0.22)"],
    [0.42, "rgba(180,140,50,0.06)"],
    [1, "rgba(180,140,50,0)"],
  ]));
  const g = einzeln ? 2.4 : 1.6;
  return (
    <mesh
      position={[0, -0.02, r * ARM_E]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[g, g * 0.55, 1]}
    >
      <planeGeometry />
      <meshBasicMaterial
        map={tex}
        color={akzent ?? "#ffffff"}
        transparent
        depthWrite={false}
        blending={akzent ? THREE.AdditiveBlending : THREE.NormalBlending}
      />
    </mesh>
  );
}

function Ring({
  ring,
  index,
  hell,
  einzeln,
  drehung,
  dreh,
  maxProRing,
  bewegt,
  onWaehle,
  kreis = false,
  akzent,
}: {
  ring: GalaxieRing;
  index: number;
  hell: boolean;
  einzeln: boolean;
  drehung: React.MutableRefObject<number[]>;
  /** Index in drehung.current */
  dreh: number;
  maxProRing: number;
  bewegt: boolean;
  onWaehle: (ring: number, produkt: number) => void;
  /** Cryptex: geschlossene Ellipse um das Logo statt offenem Arm */
  kreis?: boolean;
  akzent?: string;
}) {
  const r = kreis ? CRYPTEX_BAHN : radius(einzeln ? 0 : index, einzeln);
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
      const a =
        (k / n) * Math.PI * 2 + (drehung.current[dreh] ?? 0) + auto.current;
      const lage = kreis ? kreisLage(a, r) : armLage(index, a, r);
      g.position.set(lage.x, lage.y, lage.z);
      const vorne = lage.vorne; // 0 hinten … 1 vorne
      const nah = vorne * vorne;
      const s = kreis
        ? (0.42 + nah * 0.55) * dichte
        : einzeln
          ? (0.5 + nah * 0.95) * dichte
          : hell
            ? 0.26 + nah * 0.9
            : vorne > 0.84
              ? 0.2
              : 0.001;
      g.scale.setScalar(s);
      // Nur das vorderste Stück liegt vor dem Logo. Der Rest bleibt in der Bahn.
      const ordnung = vorne > 0.82 ? 3 : 0;
      // Teile einmal je Medaillon suchen und merken (nicht 40× traverse pro Bild)
      type Teile = {
        podest?: THREE.Mesh;
        muenze?: THREE.Mesh;
        bild?: THREE.Mesh;
      };
      let teile = g.userData.teile as Teile | undefined;
      if (!teile) {
        const t: Teile = {};
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const rolle = m.userData.rolle as keyof Teile | undefined;
          if (rolle === "podest" || rolle === "muenze" || rolle === "bild")
            t[rolle] = m;
        });
        if (t.bild) g.userData.teile = t;
        teile = t;
      }
      const { podest, muenze, bild } = teile;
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
      {hell && (
        <Bahn
          ring={index}
          basis={r}
          hell={hell}
          kreis={kreis}
          akzent={akzent}
        />
      )}
      {hell && <Kranz r={r} einzeln={einzeln} akzent={akzent} />}
      {liste.map((p, k) => (
        <Suspense key={p.sku} fallback={null}>
          <Medaillon
            url={p.medaillon}
            hell={hell}
            gruppe={(g) => {
              gruppen.current[k] = g;
            }}
            onClick={() => onWaehle(index, k)}
          />
        </Suspense>
      ))}
    </group>
  );
}

/** Gibt invalidate nach außen: Drehungen aus dem Ref lösen so ein Bild aus. */
function Zeichner({
  onZeichner,
}: {
  onZeichner: (f: (() => void) | null) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const melde = useRef(onZeichner);
  useEffect(() => {
    melde.current = onZeichner;
  });
  useEffect(() => {
    melde.current(() => invalidate());
    return () => melde.current(null);
  }, [invalidate]);
  return null;
}

/** Löst bei Zustandsänderungen ein neues Bild aus (frameloop "demand"). */
function Neuzeichnen({ dep }: { dep: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [dep, invalidate]);
  return null;
}

function Staub({
  rMax,
  schwach,
  bewegt,
}: {
  rMax: number;
  schwach: boolean;
  bewegt: boolean;
}) {
  const punkte = useRef<THREE.Points>(null);
  const pos = useMemo(
    () => staubPunkte(schwach ? 420 : 1100, rMax),
    [rMax, schwach],
  );
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.scale(1, 1, 1 / ARM_E);
    return g;
  }, [pos]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    if (bewegt && punkte.current) {
      punkte.current.rotation.y += Math.min(dt, 0.05) * 0.045;
    }
  });
  return (
    <group scale={[1, 1, ARM_E]}>
      <points ref={punkte} geometry={geo}>
        <pointsMaterial
          color="#cbb98a"
          size={0.09}
          transparent
          opacity={0.64}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  );
}

/** Treibt den Übergang nach einer Scheibenwahl (0 → 1) und ruft dabei neue Bilder ab.
 *  Beim ersten Bild läuft er auch: die erste Scheibe öffnet sich, wenn die Seite erscheint. */
function CryptexUhr({
  aktiv,
  ruhig,
  fortschrittRef,
  richtungRef,
}: {
  aktiv: number;
  ruhig: boolean;
  fortschrittRef: MutableRefObject<number>;
  /** −1 links, +1 rechts: dorthin schwingt die Kamera */
  richtungRef: MutableRefObject<number>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const roh = useRef(0);
  const letzteKat = useRef(aktiv);
  // Layout-Effekt: zurücksetzen, bevor das nächste Bild die neue Bahn voll entfaltet zeigt
  useLayoutEffect(() => {
    if (aktiv !== letzteKat.current) {
      richtungRef.current = Math.sign(aktiv - letzteKat.current);
      letzteKat.current = aktiv;
      roh.current = 0;
    }
    invalidate();
  }, [aktiv, invalidate, richtungRef]);
  useFrame((_, dt) => {
    if (ruhig) roh.current = 1;
    else if (roh.current < 1) {
      roh.current = Math.min(1, roh.current + Math.min(dt, 0.25) / 1.2);
    }
    const x = roh.current;
    fortschrittRef.current =
      x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    if (roh.current < 1) invalidate();
  });
  return null;
}

/** Markenlogo in der Mitte (Jonny 01.12.2026: „in die Mitte muss ON ME HONEY B stehen“) */
// Logo vor allen Medaillons laden: auf langsamen Handys stand sonst lange nur die Sonne da
useTexture.preload("/logo-galaxie.webp");

function Logo() {
  const tex = useTexture("/logo-galaxie.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  });
  // frameloop "demand" (ruhig/schwach): nach dem Laden einmal neu zeichnen
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [tex, invalidate]);
  const s = SONNE.kategorie.scale * 3;
  return (
    <Billboard position={[0, SONNE.kategorie.y + 0.25, 0]}>
      <mesh scale={[s, s, 1]} position={[0, 0, 0.9]} renderOrder={2}>
        <planeGeometry />
        <meshBasicMaterial
          map={tex}
          transparent
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </Billboard>
  );
}

/** Produkte der Bahn entfalten sich aus der Mitte, wenn die Scheibe liegt. */
// deterministisches Rauschen (kein Math.random im Render)
const rausch = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
let funkenTextur: THREE.Texture | null = null;

/** Honigfunken (Jonny 13.12.2026): kreisen in Kategoriefarbe um die Bahn; beim Wechsel
 *  schießen sie im Takt der Entfaltung los und leuchten auf, dann beruhigen sie sich. */
function Funken({
  farbe,
  fortschrittRef,
  bewegt,
  schwach,
}: {
  farbe: string;
  fortschrittRef: MutableRefObject<number>;
  bewegt: boolean;
  schwach: boolean;
}) {
  const n = schwach ? 36 : 120;
  // feste Eigenschaften je Funke (nur lesen); die Winkel laufen im Ref
  const daten = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        tempo: 0.12 + rausch(i, 2) * 0.3,
        h: (rausch(i, 3) - 0.5) * 0.55,
        r: CRYPTEX_BAHN * (0.9 + rausch(i, 4) * 0.2),
        phase: rausch(i, 5) * Math.PI * 2,
      })),
    [n],
  );
  const start = useMemo(() => new Float32Array(n * 3), [n]);
  const winkel = useRef<Float32Array | null>(null);
  const punkte = useRef<THREE.Points>(null);
  const mat = useRef<THREE.PointsMaterial>(null);
  const ziel = useMemo(() => new THREE.Color(farbe), [farbe]);
  const zeit = useRef(0);
  const tex = (funkenTextur ??= weicheTextur([
    [0, "rgba(255,255,255,1)"],
    [0.25, "rgba(255,240,200,0.55)"],
    [1, "rgba(255,220,150,0)"],
  ]));
  useFrame((_, dt) => {
    const f = fortschrittRef.current;
    const schub = 1 - f; // 1 direkt nach dem Wechsel, 0 in Ruhe
    const d = Math.min(dt, 0.05);
    if (bewegt || schub > 0) zeit.current += d;
    const pts = punkte.current;
    if (!pts) return;
    if (!winkel.current || winkel.current.length !== n) {
      winkel.current = Float32Array.from(
        { length: n },
        (_, i) => rausch(i, 1) * Math.PI * 2,
      );
    }
    const w = winkel.current;
    const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const p = daten[i];
      if (bewegt || schub > 0) w[i] += d * p.tempo * (1 + schub * 7);
      const lage = kreisLage(w[i], p.r);
      pos.setXYZ(
        i,
        lage.x,
        lage.y + p.h + Math.sin(zeit.current * 1.3 + p.phase) * 0.06,
        lage.z,
      );
    }
    pos.needsUpdate = true;
    const m = mat.current;
    if (m) {
      m.color.lerp(ziel, 1 - Math.exp(-d * 5));
      m.opacity = 0.5 + 0.5 * schub;
      m.size = 0.1 + 0.09 * schub;
    }
  });
  return (
    <points ref={punkte} frustumCulled={false} renderOrder={5}>
      <bufferGeometry key={n}>
        <bufferAttribute attach="attributes-position" args={[start, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={mat}
        map={tex}
        color={farbe}
        size={0.1}
        sizeAttenuation
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Bühnenlicht färbt sich in den Kategorie-Akzent und glüht beim Entfalten auf. */
function LichtTakt({
  farbe,
  fortschrittRef,
}: {
  farbe: string;
  fortschrittRef: MutableRefObject<number>;
}) {
  const licht = useRef<THREE.PointLight>(null);
  const ziel = useMemo(
    () => new THREE.Color(HONIG.glut).lerp(new THREE.Color(farbe), 0.55),
    [farbe],
  );
  useFrame((_, dt) => {
    const l = licht.current;
    if (!l) return;
    l.color.lerp(ziel, 1 - Math.exp(-Math.min(dt, 0.05) * 4));
    l.intensity = 8 + 5 * Math.sin(Math.PI * fortschrittRef.current);
  });
  return (
    <pointLight
      ref={licht}
      position={[0, 1.2, 0.6]}
      intensity={8}
      distance={12}
      color={HONIG.glut}
      decay={2}
    />
  );
}

function Entfalten({
  fortschrittRef,
  children,
}: {
  fortschrittRef: MutableRefObject<number>;
  children: ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const t = Math.max(0, Math.min(1, (fortschrittRef.current - 0.45) / 0.55));
    const s = t * t * (3 - 2 * t);
    g.current.visible = s > 0.002;
    g.current.scale.setScalar(Math.max(0.001, s));
  });
  return <group ref={g}>{children}</group>;
}

export default function GalaxieSzene(props: SzeneProps) {
  const {
    ringe,
    aktiv,
    drehung,
    onZeichner,
    angehalten = false,
    einzeln,
    maxProRing,
    sichtbar,
    reise,
    onWaehle,
    cryptex,
  } = props;
  const fortschrittRef = useRef(0);
  const richtungRef = useRef(0);
  const [schwach, setSchwach] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  // Die Zahlungsseite nutzt eine gesteuerte Uhr. Ein endloser Animationsrahmen
  // lässt page.clock.runFor nicht mehr zurückkommen.
  const [zahlung] = useState(() =>
    new URLSearchParams(window.location.search).has("payment"),
  );
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setRuhig(m.matches);
    set();
    m.addEventListener?.("change", set);
    return () => m.removeEventListener?.("change", set);
  }, []);
  const bewegt = sichtbar && !schwach && !ruhig && !einzeln && !angehalten;
  // Handys: weniger Pixel rendern (Akku, Wärme); Software-Grafik nur 1×
  const [grob] = useState(
    () => window.matchMedia?.("(pointer: coarse)").matches ?? false,
  );
  useEffect(() => {
    // Vorladen nur der ersten Produkte je Ring, der Rest lädt mit der Bahn
    for (const ring of ringe) {
      for (const p of ring.produkte.slice(0, Math.min(maxProRing, 8)))
        useTexture.preload(p.medaillon);
    }
  }, [ringe, maxProRing]);
  // Im Cryptex ist die geöffnete Scheibe eine einzelne Kategorie-Bahn
  const alsEinzeln = einzeln || !!cryptex;
  const anzahl = alsEinzeln ? 1 : ringe.length;
  const rMax = cryptex
    ? CRYPTEX_BAHN
    : armMaxRadius(radius(alsEinzeln ? 0 : anzahl - 1, alsEinzeln));
  const kameraZiel = useRef<KameraZiel | null>(null);
  const akzent = akzentFuer(ringe[aktiv]?.slug ?? "");

  return (
    <div style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <Canvas
        frameloop={bewegt && !zahlung ? "always" : "demand"}
        dpr={schwach ? 1 : grob ? [1, 1.5] : [1, 1.75]}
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
        <KameraPassung
          rMax={rMax}
          einzeln={alsEinzeln}
          zielRef={kameraZiel}
          cryptexB={cryptex ? cryptexBreite(ringe.length) : undefined}
        />
        <KameraReise
          zielRef={kameraZiel}
          reise={reise}
          ruhig={ruhig}
          takt={
            cryptex
              ? {
                  fortschrittRef,
                  richtungRef,
                  parallaxe: !grob && !angehalten,
                }
              : undefined
          }
        />
        <ambientLight intensity={0.55} color="#4a4034" />
        {cryptex ? (
          <LichtTakt farbe={akzent} fortschrittRef={fortschrittRef} />
        ) : (
          <pointLight
            position={[0, 1.2, 0.6]}
            intensity={8}
            distance={12}
            color={HONIG.glut}
            decay={2}
          />
        )}
        <Stars
          radius={70}
          depth={40}
          count={schwach ? 900 : 2200}
          factor={3}
          saturation={0}
          fade
          speed={0}
        />
        <Staub rMax={rMax} schwach={schwach} bewegt={bewegt && !zahlung} />
        {cryptex ? (
          <>
            <CryptexUhr
              aktiv={aktiv}
              ruhig={ruhig}
              fortschrittRef={fortschrittRef}
              richtungRef={richtungRef}
            />
            {!ruhig && (
              <Funken
                farbe={akzent}
                fortschrittRef={fortschrittRef}
                bewegt={bewegt && !zahlung}
                schwach={schwach || grob}
              />
            )}
            <Sonne gross={false} ruhig={ruhig} ohnePlaneten />
            <Suspense fallback={null}>
              <Logo />
            </Suspense>
            <Cryptex
              ringe={ringe}
              aktiv={aktiv}
              y={CRYPTEX_Y}
              fortschrittRef={fortschrittRef}
              bewegt={bewegt && !zahlung}
              zielRadius={CRYPTEX_BAHN}
              onWaehle={cryptex.onScheibe}
              istGezogen={cryptex.istGezogen}
              onRunter={cryptex.onScheibeRunter}
              akzent={akzent}
              ruhig={ruhig}
            />
            <Entfalten fortschrittRef={fortschrittRef}>
              <Ring
                key={ringe[aktiv].id}
                ring={ringe[aktiv]}
                index={0}
                hell
                einzeln
                drehung={drehung}
                dreh={aktiv}
                maxProRing={maxProRing}
                bewegt={bewegt}
                onWaehle={(_, k) => onWaehle(aktiv, k)}
                kreis
                akzent={akzent}
              />
            </Entfalten>
          </>
        ) : (
          <Sonne gross={!einzeln} ruhig={ruhig} />
        )}
        {!cryptex &&
          ringe.map((ring, i) =>
            einzeln && i !== aktiv ? null : (
              <Ring
                key={ring.id}
                ring={ring}
                index={einzeln ? 0 : i}
                hell={einzeln || i === aktiv}
                einzeln={einzeln}
                drehung={drehung}
                dreh={i}
                maxProRing={maxProRing}
                bewegt={bewegt}
                onWaehle={(_, k) => onWaehle(i, k)}
              />
            ),
          )}
        <Neuzeichnen dep={[aktiv, reise, angehalten]} />
        <Zeichner onZeichner={onZeichner} />
      </Canvas>
    </div>
  );
}
