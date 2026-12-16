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
  useCallback,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import {
  ARM_BOGEN,
  ARM_E,
  armLage,
  armMaxRadius,
  CRYPTEX_BAHN,
  kreisLage,
  kameraReise,
  kameraTakt,
  staubPunkte,
  type V3,
} from "@/lib/catalog/galaxie-arm";
// Die 3D-Walze ist durch den Waben-Cryptex (HTML/CSS) ersetzt (Jonny 16.12.2026);
// ihre Maße bleiben für Kamerawinkel und Bühnenhöhe.
import { CRYPTEX, cryptexBreite } from "./Cryptex";
import { nurLicht } from "./Pollen";
import { MiniModell, miniVorladen } from "./MiniModell";
import { Mittelbuehne } from "./Mittelbuehne";
import { akzentFuer, HONIG } from "@/lib/catalog/galaxie-farben";
import { useSparmodus } from "@/lib/use-leistung";
import { rendererIstSchwach, rendererName, stufeHerab } from "@/lib/leistung";

/** Höhe der Cryptex-Achse über der Umlaufbahn */
const CRYPTEX_Y = 3.05;

/** Gold bleibt unter dem Himmel: hinten fast weg, vorn nur ein ruhiger Saum. */
const PODEST_HINTEN = new THREE.Color("#3a2c14");
const PODEST_VORN = new THREE.Color("#a6843c");
/** Eigendrehung inaktiver Bahnen (rad/s), abwechselnde Richtung */
const AUTO = 0.06;
/** Startseite: Produktbahn und Bühne 40 % größer (Jonny 14.12.2026) */
const BUEHNE_S = 1.4;
/** Fokus-Startseite: Champion zusätzlich größer, er steht vorn an der Ellipse */
const FOKUS_S = 1.95; // +10 % (15.12. abends), +10 % (15.12. nachts), +10 % (16.12.), +13 % ohne Podest (16.12. früh)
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
  /** Startseite: SKU des Produkts, das gerade vorn steht (Mittelbühne) */
  buehneSku?: string;
  /** Startseite Mockup v2: Nachbarn nach außen kleiner/blasser, vorn steht nur der Champion */
  fokus?: boolean;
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
/** Geschrumpfte Walze rückt etwas tiefer, näher ans Produkt (Lücke bleibt frei). */
function walzeY(cryptexY: number, s: number) {
  return cryptexY - (1 - s) * CRYPTEX.R * 0.8;
}

function KameraPassung({
  rMax,
  einzeln,
  zielRef,
  cryptexB,
  fokus = false,
  cryptexY = CRYPTEX_Y,
  onMassstab,
}: {
  rMax: number;
  einzeln: boolean;
  zielRef: MutableRefObject<KameraZiel | null>;
  /** Breite des geschlossenen Cryptex (dann wird er statt der Bahnen eingepasst) */
  cryptexB?: number;
  /** Startseite: im Hochformat nur Champion + direkte Nachbarn einpassen (Rest darf raus) */
  fokus?: boolean;
  cryptexY?: number;
  /** Hochformat: Maßstab der Walze, damit sie ganz und mittig ins Bild passt */
  onMassstab?: (s: number) => void;
}) {
  const { size, invalidate, get } = useThree();
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const sonne = einzeln ? SONNE.kategorie : SONNE.gesamt;
    const logoOben = sonne.y + sonne.scale * 1.35;
    const vorneMedaillon = einzeln ? 1.3 : 1.15;
    // Waben-Cryptex: die Fläche unter den Waben ist auf dem Handy breiter als hoch,
    // trotzdem Handy-Einpassung (sonst zoomt die Kamera auf die ganze Bahn, Produkt winzig)
    const hochformat =
      size.width < size.height * 0.95 || (!!cryptexB && size.width < 720);
    const bahnX = rMax * BUEHNE_S * (fokus && hochformat ? 0.55 : 1.18);
    // Waben-Cryptex liegt als HTML über der Bühne: die Walze wird nicht mehr eingepasst,
    // das Produkt bekommt die ganze Fläche.
    const walzeSchrumpft = false;
    const bauePunkte = () => {
      return cryptexB
        ? [
            new THREE.Vector3(-bahnX, 0.45 * BUEHNE_S, 0),
            new THREE.Vector3(bahnX, 0.45 * BUEHNE_S, 0),
            new THREE.Vector3(0, 1.25 * BUEHNE_S, rMax * ARM_E * BUEHNE_S),
            new THREE.Vector3(0, -0.15 * BUEHNE_S, rMax * ARM_E * BUEHNE_S),
            ...(fokus
              ? [
                  new THREE.Vector3(
                    0,
                    1.6 * FOKUS_S * BUEHNE_S,
                    rMax * ARM_E * 0.8 * BUEHNE_S,
                  ),
                ]
              : []),
          ]
        : [
            new THREE.Vector3(-rMax * (einzeln ? 1.22 : 1.02), 0.45, 0),
            new THREE.Vector3(rMax * (einzeln ? 1.22 : 1.02), 0.45, 0),
            new THREE.Vector3(0, logoOben, 0),
            new THREE.Vector3(0, vorneMedaillon, rMax * ARM_E),
            new THREE.Vector3(0, 0.15, -rMax * ARM_E),
          ];
    };
    // Start klein (so breit wie früher die aktive Scheibe ±1,6), dann wachsen lassen, bis
    // die Walze die Breite füllt, ohne dass die Kamera zurückweichen muss
    let massstab =
      walzeSchrumpft && cryptexB
        ? Math.min(1, (CRYPTEX.abstand * 3.2) / cryptexB)
        : 1;
    let punkte = bauePunkte();
    const look = cryptexB
      ? new THREE.Vector3(0, cryptexY * 0.45, 0)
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
    const einpassen = () => {
      let lo = 2;
      let hi = 80;
      for (let i = 0; i < 28; i++) {
        const mid = (lo + hi) / 2;
        if (passt(mid)) hi = mid;
        else lo = mid;
      }
      passt(hi);
      return hi;
    };
    const mittig = () => {
      // Handy 15.12.2026: oben blieb ein Viertel leer, weil nur die Unterkante begrenzte.
      // Inhalt senkrecht mittig: Blickpunkt um die halbe Restlücke verschieben, neu einpassen.
      for (let i = 0; i < 4; i++) {
        const d = einpassen();
        const ys = punkte.map((p) => p.clone().project(cam).y);
        const mitte = (Math.max(...ys) + Math.min(...ys)) / 2;
        if (Math.abs(mitte) < 0.01) break;
        look.y += mitte * d * Math.tan((cam.fov * Math.PI) / 360);
      }
      einpassen();
    };
    mittig();
    if (walzeSchrumpft && cryptexB) {
      // Maßstab und Kamera hängen voneinander ab: wenige Runden genügen
      for (let i = 0; i < 4; i++) {
        const mitte = new THREE.Vector3(0, walzeY(cryptexY, massstab), 0);
        const a = mitte.clone().project(cam).x;
        const b = mitte.clone().setX(1).project(cam).x;
        const proEinheit = Math.abs(b - a);
        const neu = Math.min(1, 0.9 / ((proEinheit * cryptexB) / 2));
        if (Math.abs(neu - massstab) < 0.004) break;
        massstab = neu;
        punkte = bauePunkte();
        mittig();
      }
    }
    onMassstab?.(massstab);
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
    fokus,
    cryptexY,
    onMassstab,
  ]);
  return null;
}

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

/** Pollenstrom (Jonny 16.12.2026: „andere Formen statt sichtbarer Kreise“): goldene Funken
 *  fließen die Bahn entlang. Der Weg ist nur durch Bewegung zu ahnen, nie als Linie gezeichnet.
 *  Gleiches Prinzip wie vorher: Deckkraft folgt der Aktivität, in Ruhe unsichtbar und ohne Rechnen.
 *  Vorlage: docs/THEMEN-VORLAGEN.md („Pollenstrom“). */
let pollenTextur: THREE.Texture | null = null;
function pollenBild() {
  return weicheTextur([
    [0, "rgba(255,246,214,1)"],
    [0.22, "rgba(255,210,110,0.75)"],
    [0.55, "rgba(233,181,71,0.18)"],
    [1, "rgba(233,181,71,0)"],
  ]);
}
function Pollenstrom({
  ring,
  basis,
  kreis = false,
  akzent,
  deckRef,
}: {
  ring: number;
  basis: number;
  kreis?: boolean;
  /** Kategorie-Akzent mischt sich ins Gold */
  akzent?: string;
  deckRef?: MutableRefObject<number>;
}) {
  const N = kreis ? 72 : 48;
  const mat = useRef<THREE.PointsMaterial | null>(null);
  const punkte = useRef<THREE.Object3D & { geometry?: THREE.BufferGeometry }>(
    null,
  );
  const tex = (pollenTextur ??= pollenBild());
  const daten = useMemo(() => {
    // feste Zufallswerte je Funke (Startlage, Tempo, Abstand zur Bahn, Größe des Schwebens)
    let saat = 7 + ring * 13;
    const zufall = () => {
      saat = (saat * 16807) % 2147483647;
      return saat / 2147483647;
    };
    const phase = new Float32Array(N);
    const tempo = new Float32Array(N);
    const versatz = new Float32Array(N);
    const schweben = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      phase[i] = zufall();
      tempo[i] = 0.025 + zufall() * 0.035;
      versatz[i] = (zufall() - 0.5) * 0.09;
      schweben[i] = 0.02 + zufall() * 0.07;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(N * 3), 3),
    );
    geo.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(N * 3), 3),
    );
    return { phase, tempo, versatz, schweben, geo };
  }, [N, ring]);
  useEffect(() => () => daten.geo.dispose(), [daten]);
  const farbe = useMemo(() => {
    const g = new THREE.Color("#ffc847");
    return akzent ? g.lerp(new THREE.Color(akzent), 0.35) : g;
  }, [akzent]);
  const weg = useRef(0);
  useFrame((state, dt) => {
    const deck = deckRef ? deckRef.current : 1;
    if (mat.current) mat.current.opacity = deck;
    const geo = punkte.current?.geometry;
    if (deck < 0.01 || !geo) return;
    // in Bewegung strömen die Funken schneller
    weg.current += Math.min(dt, 0.1) * (1 + deck * 3);
    const t = state.clock.elapsedTime;
    const pos = geo.attributes.position.array as Float32Array;
    const col = geo.attributes.color.array as Float32Array;
    for (let i = 0; i < N; i++) {
      const u = (daten.phase[i] + weg.current * daten.tempo[i]) % 1;
      const b = basis * (1 + daten.versatz[i]);
      const lage = kreis
        ? kreisLage(u * Math.PI * 2, b)
        : armLage(ring, Math.PI / 2 + ARM_BOGEN * (2 * u - 1), b);
      pos[i * 3] = lage.x;
      pos[i * 3 + 1] =
        lage.y + Math.sin(t * 1.7 + daten.phase[i] * 40) * daten.schweben[i];
      pos[i * 3 + 2] = lage.z;
      // vorne heller, hinten fast verglüht; an den Enden offener Arme ausblenden
      const ende = kreis ? 1 : Math.sin(Math.PI * u);
      const licht = (0.18 + 0.82 * lage.vorne * lage.vorne) * ende;
      col[i * 3] = farbe.r * licht;
      col[i * 3 + 1] = farbe.g * licht;
      col[i * 3 + 2] = farbe.b * licht;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  });
  return (
    <points ref={punkte} geometry={daten.geo} raycast={() => null}>
      <pointsMaterial
        ref={(m) => {
          mat.current = m;
          // nur Licht addieren, Alpha der (durchsichtigen) Leinwand nicht anfassen
          if (m) nurLicht(m);
        }}
        map={tex}
        size={0.3}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0}
        depthWrite={false}
      />
    </points>
  );
}

function Medaillon({
  url,
  hell,
  onClick,
  gruppe,
  mini,
  bewegt = false,
  akzent,
  phase = 0,
}: {
  url: string;
  hell: boolean;
  onClick: () => void;
  gruppe: (g: THREE.Group | null) => void;
  /** Nachbar des Champions: echtes 3D-Modell statt Foto (Jonny 16.12.2026) */
  mini?: string;
  bewegt?: boolean;
  akzent?: string;
  phase?: number;
}) {
  const tex = useTexture(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  });
  const [geladen, setGeladen] = useState(false);
  const geladenMelden = useCallback((ok: boolean) => setGeladen(ok), []);
  const modell = !!mini && geladen;
  return (
    <group ref={gruppe}>
      {mini && (
        <>
          <MiniModell
            sku={mini}
            bewegt={bewegt}
            phase={phase}
            onGeladen={geladenMelden}
            onClick={onClick}
          />
          {modell && (
            // Lichtschein in Kategoriefarbe unter dem Mini-Modell
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.01, 0]}
              raycast={() => null}
            >
              <circleGeometry args={[0.62, 40]} />
              <meshBasicMaterial
                map={schein()}
                color={akzent ?? "#ffc847"}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                toneMapped={false}
              />
            </mesh>
          )}
        </>
      )}
      {/* goldenes Podest */}
      <mesh
        position={[0, -0.03, 0]}
        scale={[0.62, 1, 0.62 * ARM_E * 1.7]}
        userData={{ rolle: "podest" }}
      >
        <cylinderGeometry args={[1, 1, 0.05, 48]} />
        <meshBasicMaterial color="#3a2c14" transparent opacity={0.2} />
      </mesh>
      <Billboard position={[0, 0.56, 0]} visible={!modell}>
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

let scheinTextur: THREE.Texture | null = null;
function schein() {
  return (scheinTextur ??= weicheTextur([
    [0, "rgba(255,220,150,0.55)"],
    [0.5, "rgba(255,200,120,0.16)"],
    [1, "rgba(255,200,120,0)"],
  ]));
}

/** Lichtkranz unter dem Produkt vorne auf der aktiven Bahn */
// Einmal je Seite: der Kranz wird bei jedem Kategoriewechsel neu aufgebaut
let kranzTextur: THREE.Texture | null = null;
function Kranz({
  r,
  einzeln,
  akzent,
  deckRef,
}: {
  r: number;
  einzeln: boolean;
  akzent?: string;
  deckRef?: MutableRefObject<number>;
}) {
  const kranzMat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    if (deckRef && kranzMat.current) kranzMat.current.opacity = deckRef.current;
  });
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
        ref={kranzMat}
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
  fokus = false,
  fortschrittRef,
  richtungRef,
  aktivRef,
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
  fokus?: boolean;
  /** Cryptex-Wechsel (0 → 1): der Kreis wirbelt mit dem Gyroskop auf und rastet ein */
  fortschrittRef?: MutableRefObject<number>;
  richtungRef?: MutableRefObject<number>;
  /** gemeinsamer Aktivitätswert 0…1: steigt bei Wischen/Wechsel, klingt langsam ab */
  aktivRef?: MutableRefObject<number>;
}) {
  const r = kreis ? CRYPTEX_BAHN : radius(einzeln ? 0 : index, einzeln);
  const liste = ring.produkte.slice(0, maxProRing);
  const n = liste.length;
  const gruppen = useRef<(THREE.Group | null)[]>([]);
  const auto = useRef(0);
  const richtung = index % 2 ? -1 : 1;
  // Lebendiger Kreis (Jonny 16.12.2026): Zeit, letzte Drehung und Schwung beim Weiterschalten
  const zeit = useRef(0);
  const letzteDrehung = useRef<number | null>(null);
  const schwung = useRef(0);
  // Index des vordersten Produkts (Champion); seine Nachbarn ±2 werden 3D-Modelle
  const [vorn, setVorn] = useState(-1);
  const vornRef = useRef(-1);

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    if (bewegt && !hell) auto.current += d * AUTO * richtung;
    if (bewegt) zeit.current += d;
    const t = zeit.current;
    // Weiterschalten: Winkelgeschwindigkeit → Schwung, klingt weich ab
    const dNow = drehung.current[dreh] ?? 0;
    if (letzteDrehung.current !== null && d > 0) {
      const v = Math.abs(dNow - letzteDrehung.current) / d;
      schwung.current = Math.max(
        schwung.current * Math.exp(-d * 3.2),
        Math.min(1, v / 4),
      );
    }
    letzteDrehung.current = dNow;
    const lebt = kreis && !!fortschrittRef;
    // Gyroskop-Wechsel: p 0 → 1; daempf 1 → 0 wie Gyroskop/ChampionSchwung
    const p = lebt ? Math.max(0, Math.min(1, fortschrittRef.current)) : 1;
    const daempf = Math.pow(1 - p, 1.1);
    const rDir = richtungRef?.current || 1;
    if (aktivRef) {
      // schnell an, langsam aus: Licht-Geometrie entsteht durch Bewegung
      const ziel = Math.min(1, Math.max(daempf * 1.3, schwung.current * 1.6));
      const a = aktivRef.current;
      const k = ziel > a ? 10 : 1.4;
      aktivRef.current = a + (ziel - a) * (1 - Math.exp(-d * k));
      if (aktivRef.current < 0.003) aktivRef.current = 0;
    }
    // Atmen im Ruhezustand, Auffächern im Wechsel
    const rr = lebt ? r * (1 + 0.022 * Math.sin(t * 0.5) + 0.32 * daempf) : r;
    // Wirbel: der Kreis dreht im Wechsel nach und rastet bei p = 1 exakt ein
    const wirbel = lebt ? rDir * daempf * Math.PI * 0.9 : 0;
    const dichte = Math.min(1, 16 / n);
    let besteK = -1;
    let besteV = -1;
    for (let k = 0; k < n; k++) {
      const g = gruppen.current[k];
      if (!g) continue;
      const a = (k / n) * Math.PI * 2 + dNow + auto.current + wirbel;
      const lage = kreis ? kreisLage(a, rr) : armLage(index, a, r);
      g.position.set(lage.x, lage.y, lage.z);
      const vorne = lage.vorne; // 0 hinten … 1 vorne
      if (vorne > besteV) {
        besteV = vorne;
        besteK = k;
      }
      const nah = vorne * vorne;
      // Fokus: der vordere Platz gehört dem Champion auf dem Podest, die Nachbarn
      // werden nach außen deutlich kleiner (Mockup v2: 190/140/100 px).
      const mitte = fokus ? Math.max(0, (vorne - 0.93) / 0.07) : 0;
      const s = kreis
        ? fokus
          ? (0.24 + nah * nah * 1.16) * Math.max(dichte, 0.72) * (1 - mitte)
          : (0.42 + nah * 0.55) * dichte
        : einzeln
          ? (0.5 + nah * 0.95) * dichte
          : hell
            ? 0.26 + nah * 0.9
            : vorne > 0.84
              ? 0.2
              : 0.001;
      if (lebt) {
        // Schweben je Produkt (eigene Phase), beim Weiterschalten federn alle kurz hoch
        g.position.y +=
          0.07 * Math.sin(t * 1.25 + k * 1.9) * (0.4 + 0.6 * (1 - vorne)) +
          0.22 * schwung.current * (1 - vorne * 0.6) +
          0.5 * daempf * Math.sin(k * 2.3 + p * Math.PI * 2);
        // Einrasten der Reihe nach: vorne zuerst, hinten zuletzt
        const spaet = (1 - vorne) * 0.28;
        const ein = Math.max(0, Math.min(1, (p - 0.42 - spaet) / 0.3));
        const glatt = ein * ein * (3 - 2 * ein);
        g.scale.setScalar(
          Math.max(0.001, s * glatt * (1 + 0.08 * schwung.current)),
        );
      } else g.scale.setScalar(s);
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
      // Cryptex-Kreis (Jonny 16.12.2026): keine braunen Sockel, die Produkte schweben frei
      if (podest) podest.visible = !kreis;
      if (podMat && !kreis) {
        podMat.color
          .copy(PODEST_HINTEN)
          .lerp(PODEST_VORN, hell ? nah : vorne * 0.25);
        podMat.opacity = hell ? 0.14 + nah * 0.28 : 0.06 + vorne * 0.06;
      }
      if (muenzMat)
        muenzMat.opacity = fokus ? 0.2 + nah * nah * 0.75 : 0.35 + nah * 0.55;
      if (bildMat) {
        const o = fokus
          ? 0.12 + nah * nah * 0.88
          : hell
            ? 0.3 + nah * 0.7
            : 0.14 + vorne * 0.18;
        bildMat.opacity = o;
        bildMat.transparent = true;
        bildMat.depthWrite = nah > 0.7;
        bildMat.color.setScalar(hell ? 0.78 + nah * 0.22 : 0.62);
      }
    }
    // vorderstes Produkt gewechselt → Nachbarn neu bestimmen (selten, kein Re-Render je Bild)
    if (besteK !== vornRef.current) {
      vornRef.current = besteK;
      setVorn(besteK);
    }
  });
  const mitModellen = kreis && fokus && !!fortschrittRef;
  const abstand = (k: number) => {
    const d = Math.abs(k - vorn);
    return Math.min(d, n - d);
  };
  useEffect(() => {
    if (!mitModellen || vorn < 0) return;
    // übernächste Nachbarn schon laden, damit Weiterschalten flüssig bleibt
    for (const d of [3, -3]) miniVorladen(liste[(vorn + d + n) % n].sku);
  }, [mitModellen, vorn, liste, n]);

  return (
    <group>
      {mitModellen && (
        // weiches Raumlicht für die Mini-Modelle (die Fotos brauchten keins)
        <hemisphereLight args={["#ffffff", "#7a5a30", 1.6]} />
      )}
      {hell && (
        <Pollenstrom
          ring={index}
          basis={r}
          kreis={kreis}
          akzent={akzent}
          deckRef={aktivRef}
        />
      )}
      {hell && (
        <Kranz r={r} einzeln={einzeln} akzent={akzent} deckRef={aktivRef} />
      )}
      {liste.map((p, k) => (
        <Suspense key={p.sku} fallback={null}>
          <Medaillon
            url={p.medaillon}
            hell={hell}
            gruppe={(g) => {
              gruppen.current[k] = g;
            }}
            onClick={() => onWaehle(index, k)}
            mini={
              mitModellen && vorn >= 0 && abstand(k) >= 1 && abstand(k) <= 2
                ? p.sku
                : undefined
            }
            bewegt={bewegt}
            akzent={akzent}
            phase={k * 1.3}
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
      roh.current = Math.min(1, roh.current + Math.min(dt, 0.25) / 1.6);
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
        ref={(m) => {
          mat.current = m;
          if (m) nurLicht(m);
        }}
        map={tex}
        color={farbe}
        size={0.1}
        sizeAttenuation
        transparent
        depthWrite={false}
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

/** Gyroskop (Jonny 15.12.2026): Kategorie und Produkte hängen wie in einer Kardan-
 *  aufhängung zusammen. Beim Wechsel kippt die Bahn steil weg, präzediert um die Hochachse
 *  und nutiert gedämpft in die Waagerechte – wie ein Kreisel, der sich fängt.
 *  Am Ende (fortschritt = 1) ist alles exakt null: die Einrastung der Produkte bleibt gültig. */
function Gyroskop({
  fortschrittRef,
  richtungRef,
  ruhig,
  children,
}: {
  fortschrittRef: MutableRefObject<number>;
  richtungRef: MutableRefObject<number>;
  ruhig: boolean;
  children: ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const h = g.current;
    if (!h) return;
    const p = ruhig ? 1 : Math.max(0, Math.min(1, fortschrittRef.current));
    const u = 1 - p;
    const r = richtungRef.current || 1;
    // gedämpfte Nutation: Amplitude fällt mit u², Frequenz steigt leicht (Kreisel fängt sich)
    // Jonny 15.12. nachts: kräftiger sichtbar – größere Auslenkung, langsameres Abklingen
    const daempf = Math.pow(u, 1.1);
    h.rotation.set(
      daempf * 1.45 * Math.cos(p * Math.PI * 3.2),
      -r * daempf * Math.PI * 1.1,
      r * daempf * 0.75 * Math.sin(p * Math.PI * 4.1),
    );
  });
  return <group ref={g}>{children}</group>;
}

/** Champion schwingt mit (Jonny 16.12.2026): Das Bühnenprodukt ist Teil der Animation.
 *  Beim Kategoriewechsel hebt es sich, kippt und dreht mit dem Gyroskop (gedämpfter als die
 *  Bahn, damit es lesbar bleibt) und setzt dann auf; im Ruhezustand schwebt es sanft. */
function ChampionSchwung({
  fortschrittRef,
  richtungRef,
  ruhig,
  bewegt,
  children,
}: {
  fortschrittRef: MutableRefObject<number>;
  richtungRef: MutableRefObject<number>;
  ruhig: boolean;
  bewegt: boolean;
  children: ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  const zeit = useRef(0);
  useFrame((_, dt) => {
    const h = g.current;
    if (!h) return;
    const p = ruhig ? 1 : Math.max(0, Math.min(1, fortschrittRef.current));
    const u = 1 - p;
    const r = richtungRef.current || 1;
    if (bewegt && !ruhig) zeit.current += Math.min(dt, 0.1);
    const t = zeit.current;
    const daempf = Math.pow(u, 1.1);
    // Ruhe: Schweben und leichtes Wiegen; Wechsel: Kippen + Präzession wie das Gyroskop
    h.rotation.set(
      daempf * 0.5 * Math.cos(p * Math.PI * 3.2) + 0.03 * Math.sin(t * 0.6),
      -r * daempf * Math.PI * 0.7,
      r * daempf * 0.32 * Math.sin(p * Math.PI * 4.1) +
        0.025 * Math.cos(t * 0.45),
    );
    h.position.y = daempf * 0.2 + 0.05 * Math.sin(t * 1.1);
  });
  return <group ref={g}>{children}</group>;
}

/** Kardanringe um den Champion – als Pollenschwärme (Jonny 16.12.2026: „andere Formen statt
 *  sichtbarer Kreise“). Drei Schwärme kreisen auf den alten Reifenbahnen, mit Lücken und
 *  eigenem Tempo; beim Kategoriewechsel wirbeln sie um verschiedene Achsen und legen sich
 *  dann flach ums Podest. Kein Strich mehr, nur Licht in Bewegung.
 *  Vorlage: docs/THEMEN-VORLAGEN.md („Pollenstrom“). */
function Kardanringe({
  fortschrittRef,
  richtungRef,
  akzent,
  bewegt,
  ruhig,
  aktivRef,
}: {
  fortschrittRef: MutableRefObject<number>;
  richtungRef: MutableRefObject<number>;
  akzent: string;
  bewegt: boolean;
  ruhig: boolean;
  aktivRef?: MutableRefObject<number>;
}) {
  const ringe = useRef<(THREE.Group | null)[]>([]);
  const kreisel = useRef<(THREE.Object3D | null)[]>([]);
  const mats = useRef<(THREE.PointsMaterial | null)[]>([]);
  const zeit = useRef(0);
  const tex = (pollenTextur ??= pollenBild());
  const geo = useMemo(
    () =>
      [0.98, 1.1, 1.22].map((r, ring) => {
        // Funken in Grüppchen: dichte Wolken mit Lücken dazwischen statt gleichmäßiger Linie
        let saat = 11 + ring * 29;
        const zufall = () => {
          saat = (saat * 16807) % 2147483647;
          return saat / 2147483647;
        };
        const n = 54 + ring * 12;
        const pos = new Float32Array(n * 3);
        const col = new Float32Array(n * 3);
        const wolken = 5 + ring;
        for (let i = 0; i < n; i++) {
          const w = (i % wolken) / wolken;
          const a = (w + (zufall() - 0.5) * 0.11) * Math.PI * 2;
          const rr = r * (1 + (zufall() - 0.5) * 0.06);
          pos[i * 3] = Math.cos(a) * rr;
          pos[i * 3 + 1] = Math.sin(a) * rr;
          pos[i * 3 + 2] = (zufall() - 0.5) * 0.05;
          const hell = 0.45 + zufall() * 0.55;
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = hell;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        return g;
      }),
    [],
  );
  useEffect(() => () => geo.forEach((x) => x.dispose()), [geo]);
  useFrame((_, dt) => {
    const p = ruhig ? 1 : Math.max(0, Math.min(1, fortschrittRef.current));
    const u = 1 - p;
    const r = richtungRef.current || 1;
    if (bewegt && !ruhig) zeit.current += Math.min(dt, 0.1);
    const t = zeit.current;
    // Auslenkung: im Wechsel groß, im Ruhezustand ein Hauch
    const w = Math.pow(u, 1.5);
    ringe.current.forEach((m, i) => {
      if (!m) return;
      const k = i + 1;
      // die Schwärme kreisen auf ihrer Bahn, gegenläufig; im Wechsel schneller
      const kr = kreisel.current[i];
      if (kr)
        kr.rotation.z +=
          Math.min(dt, 0.1) * (0.12 + w * 1.6) * (i % 2 ? -1 : 1) * r;
      // flach liegend (−π/2 um X) ist die Ruhelage
      m.rotation.set(
        -Math.PI / 2 +
          w * Math.PI * (0.5 + 0.22 * k) * Math.sin(p * Math.PI * (1.5 + k)) +
          0.08 * Math.sin(t * 0.35 * k),
        r * w * Math.PI * 0.8 * k,
        w * Math.PI * 0.35 * Math.cos(p * Math.PI * (2 + k)) +
          0.08 * Math.cos(t * 0.27 * k),
      );
      // im Wechsel heben sie sich mit dem Produkt, danach liegen sie auf Podesthöhe
      m.position.y = 0.26 + w * (0.45 + 0.12 * k);
    });
    // in Ruhe unsichtbar, beim Wechsel/Wischen zeichnen sie sich aus Licht
    const a = aktivRef ? aktivRef.current : 0.45 + w * 0.5;
    ringe.current.forEach((m, i) => {
      if (!m) return;
      const mt = mats.current[i];
      if (mt) mt.opacity = Math.max(a, w) * (i === 0 ? 1 : 0.85);
      m.visible = Math.max(a, w) > 0.005;
    });
  });
  return (
    <group>
      {geo.map((x, i) => (
        <group
          key={i}
          ref={(m) => {
            ringe.current[i] = m;
          }}
        >
          <points
            geometry={x}
            ref={(p) => {
              kreisel.current[i] = p;
            }}
            raycast={() => null}
          >
            <pointsMaterial
              ref={(m) => {
                mats.current[i] = m;
                if (m) nurLicht(m);
              }}
              map={tex}
              color={i === 0 ? akzent : "#f3d27a"}
              size={i === 0 ? 0.2 : 0.16}
              sizeAttenuation
              vertexColors
              transparent
              opacity={0}
              depthWrite={false}
              toneMapped={false}
            />
          </points>
        </group>
      ))}
    </group>
  );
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
  // Sparmodus (lib/leistung.ts): Bewegung bleibt, aber weniger Pixel und Teilchen
  const spar = useSparmodus();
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
  // Fokus-Startseite: Cryptex höher, damit der größere Champion frei darunter steht
  // Fokus: Abstand wächst mit dem Champion, sonst stößt sein Kragen an die Walze (Handy 15.12.)
  const cryptexY = props.fokus
    ? CRYPTEX_Y + 1.15 + (FOKUS_S - 1.3) * 1.6 * BUEHNE_S + 0.35
    : CRYPTEX_Y;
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
  const [, setWalzeS] = useState(1);
  // Licht-Geometrie: Bahn, Kranz, Kardanringe nur bei Bewegung sichtbar
  const aktivRef = useRef(0);
  const akzent = akzentFuer(ringe[aktiv]?.slug ?? "");

  return (
    <div style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <Canvas
        frameloop={bewegt && !zahlung ? "always" : "demand"}
        dpr={schwach || spar ? 1 : grob ? [1, 1.5] : [1, 1.75]}
        camera={{ position: [0, 5, 11], fov: 40 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          const name = rendererName(gl.getContext());
          setSchwach(/swiftshader|llvmpipe|software|softpipe/i.test(name));
          if (rendererIstSchwach(name)) stufeHerab();
        }}
        style={{ background: "transparent" }}
      >
        <KameraPassung
          rMax={rMax}
          einzeln={alsEinzeln}
          zielRef={kameraZiel}
          cryptexB={cryptex ? cryptexBreite(ringe.length) : undefined}
          fokus={props.fokus}
          cryptexY={cryptexY}
          onMassstab={setWalzeS}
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
                  parallaxe: !grob && !spar && !angehalten,
                }
              : undefined
          }
        />
        <ambientLight intensity={0.8} color="#6a5a44" />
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
        {/* Jonny 16.12.2026: kein Weltall mehr (Sterne, Staub) – nur das Produkt-Prinzip */}
        {!cryptex && (
          <>
            <Stars
              radius={70}
              depth={40}
              count={schwach || spar ? 900 : 2200}
              factor={3}
              saturation={0}
              fade
              speed={0}
            />
            <Staub
              rMax={rMax}
              schwach={schwach || spar}
              bewegt={bewegt && !zahlung}
            />
          </>
        )}
        {cryptex ? (
          <>
            <CryptexUhr
              aktiv={aktiv}
              ruhig={ruhig}
              fortschrittRef={fortschrittRef}
              richtungRef={richtungRef}
            />
            {/* Eine Teilchensprache: auf der Fokus-Startseite übernimmt der Pollenflug der
                Bühne, die Funken bleiben für die übrigen Ansichten */}
            {!ruhig && !props.fokus && (
              <Funken
                farbe={akzent}
                fortschrittRef={fortschrittRef}
                bewegt={bewegt && !zahlung}
                schwach={schwach || grob || spar}
              />
            )}
            {/* Mitte = Produktbühne der Arena (Jonny 14.12.2026): statt Logo und Sonne
                steht das Produkt, das gerade vorn ist, auf dem Podest */}
            <group scale={BUEHNE_S}>
              {/* Fokus (Mockup v2): der Champion steht vorn am Rand der Ellipse und ist so
                  groß wie der Cryptex; man kann ihn mit dem Finger drehen. */}
              <group
                position={[0, 0, props.fokus ? CRYPTEX_BAHN * ARM_E * 0.8 : 0]}
                scale={props.fokus ? FOKUS_S : 1}
              >
                <ChampionSchwung
                  fortschrittRef={fortschrittRef}
                  richtungRef={richtungRef}
                  ruhig={ruhig}
                  bewegt={bewegt && !zahlung}
                >
                  <Mittelbuehne
                    sku={props.buehneSku ?? null}
                    ruhig={ruhig}
                    bewegt={bewegt && !zahlung}
                    akzent={akzent}
                    onGreifen={
                      props.fokus ? cryptex.onScheibeRunter : undefined
                    }
                  />
                </ChampionSchwung>
                {props.fokus && (
                  <Kardanringe
                    aktivRef={aktivRef}
                    fortschrittRef={fortschrittRef}
                    richtungRef={richtungRef}
                    akzent={akzent}
                    bewegt={bewegt && !zahlung}
                    ruhig={ruhig}
                  />
                )}
              </group>
            </group>
            <group scale={BUEHNE_S}>
              <Entfalten fortschrittRef={fortschrittRef}>
                <Gyroskop
                  fortschrittRef={fortschrittRef}
                  richtungRef={richtungRef}
                  ruhig={ruhig}
                >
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
                    fokus={props.fokus}
                    fortschrittRef={fortschrittRef}
                    richtungRef={richtungRef}
                    aktivRef={aktivRef}
                  />
                </Gyroskop>
              </Entfalten>
            </group>
          </>
        ) : (
          // Kategorie-Seiten: auch hier steht das vordere Produkt auf der Bühne (Jonny 14.12.)
          <Mittelbuehne
            sku={props.buehneSku ?? null}
            ruhig={ruhig}
            bewegt={bewegt && !zahlung}
            akzent={akzent}
          />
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
