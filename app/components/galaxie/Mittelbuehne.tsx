"use client";
/**
 * Mittelbühne (Jonny 14.12.2026): Wo früher Logo und Sonne standen, steht jetzt das Produkt,
 * das gerade vorn ist – frei schwebend über einem Lichtring in Kategoriefarbe.
 * Kamera, Bahn und Cryptex bleiben; nur die Mitte wechselt ihre Rolle.
 *
 * Wechsel: das alte Produkt versinkt im Podest, das neue fährt hoch (Gladiator-Auftritt) und
 * der Lichtring flammt auf. Geladen wird erst nach kurzer Ruhe (schnelles Blättern lädt nicht
 * jedes Modell). Ohne Modell (Laden/Fehler) bleibt das Podest mit Lichtring stehen.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import * as THREE from "three";
import { Pollen } from "./Pollen";
import { modellPfad } from "@/lib/catalog/modell-pfad";
import { faerbeRohling } from "@/lib/catalog/rohling-farbe";

const PODEST_R = 0.78;
const PODEST_H = 0.14;
/** Größte Kante des Produkts auf der Bühne (Szeneneinheiten) */
const PRODUKT_GROESSE = 1.35;
const WARTE_MS = 280;
/** Deckkraft des Bodenscheins in Ruhe */
const RUHE_SCHEIN = 0.38;

// Unsichtbare Bühne (Jonny 16.12.2026): radialer Verlauf, innen hell, außen null – kein Rand
let schein: THREE.Texture | null = null;
/** Schnittebene für das Materialisieren: sichtbar bleibt alles unterhalb von `constant`. */
function setzeSchnitt(o: THREE.Object3D, ebenen: THREE.Plane[] | null): void {
  o.traverse((k) => {
    const m = (k as THREE.Mesh).material as
      | THREE.Material
      | THREE.Material[]
      | undefined;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      x.clippingPlanes = ebenen;
      x.needsUpdate = true;
    }
  });
}

/** Sechseckiger Scan-Rahmen (Waben-Linie), der das Produkt aufbaut */
function scanTextur(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.translate(128, 128);
  g.strokeStyle = "#ffffff";
  g.shadowColor = "#ffffff";
  for (const [r, w, a] of [
    [118, 3, 1],
    [104, 1.5, 0.5],
  ] as const) {
    g.globalAlpha = a;
    g.lineWidth = w;
    g.shadowBlur = 10;
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const wkl = (Math.PI / 3) * i + Math.PI / 6;
      const x = Math.cos(wkl) * r;
      const y = Math.sin(wkl) * r;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
  // leiser Schleier innen
  const v = g.createRadialGradient(0, 0, 0, 0, 0, 110);
  v.addColorStop(0, "rgba(255,255,255,0.18)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  g.globalAlpha = 1;
  g.fillStyle = v;
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bodenSchein(): THREE.Texture {
  if (schein) return schein;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, "rgba(255,255,255,0.9)");
  v.addColorStop(0.35, "rgba(255,255,255,0.35)");
  v.addColorStop(0.7, "rgba(255,255,255,0.08)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  schein = new THREE.CanvasTexture(c);
  return schein;
}

let loader: GLTFLoader | null = null;
export function gltfLoader(): GLTFLoader {
  if (loader) return loader;
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/gltf/");
  loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return loader;
}

export function freigeben(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      if (!mat) return;
      Object.values(mat).forEach((v) => {
        if (v instanceof THREE.Texture) v.dispose();
      });
      mat.dispose();
    });
  });
}

/** Modell auf Bühnengröße bringen: größte Kante = PRODUKT_GROESSE, Unterkante auf 0, mittig */
function einpassen(szene: THREE.Object3D): THREE.Group {
  const huelle = new THREE.Group();
  huelle.add(szene);
  const box = new THREE.Box3().setFromObject(szene);
  const g = new THREE.Vector3();
  const c = new THREE.Vector3();
  box.getSize(g);
  box.getCenter(c);
  const k = PRODUKT_GROESSE / Math.max(g.x, g.y, g.z, 1e-6);
  szene.scale.multiplyScalar(k);
  szene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  szene.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.isMesh) m.castShadow = true;
  });
  return huelle;
}

export function Mittelbuehne({
  sku,
  ruhig,
  bewegt,
  akzent,
  onGreifen,
}: {
  sku: string | null;
  ruhig: boolean;
  bewegt: boolean;
  akzent: string;
  /** Startseite: Produkt mit dem Finger drehen (Jonny 15.12.); sperrt solange das Bahn-Ziehen */
  onGreifen?: () => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const kamera = useThree((s) => s.camera);
  // aktuelles Modell als Ref: useFrame darf nie ein schon freigegebenes Modell aus einer
  // alten Render-Closure anfassen (Aufblitzen beim Tausch, Handy-Messung 17.12.2026)
  const aktuell = useRef<THREE.Group | null>(null);
  // gezeigtes Modell und das, das gerade nachkommt
  const [gezeigt, setGezeigt] = useState<THREE.Group | null>(null);
  const naechstes = useRef<THREE.Group | null>(null);
  // Modell konnte nicht geladen werden: altes Produkt löst sich auf, Bühne bleibt leer
  // (sonst stünde das vorige Produkt unter dem neuen Namen – Handy-Test 16.12.2026)
  const leeren = useRef(false);
  const halter = useRef<THREE.Group>(null);
  const licht = useRef<THREE.MeshBasicMaterial>(null);
  // Studiolicht (Jonny 16.12.2026): schwarze Rohlinge waren nur Schattenrisse
  const spot = useRef<THREE.SpotLight>(null);
  const spotZiel = useRef<THREE.Object3D>(null);
  const konturFarbe = useMemo(() => new THREE.Color(akzent), [akzent]);
  // Materialisieren (Jonny 16.12.2026): Produkt baut sich hinter einer Waben-Scanlinie auf
  const schnittRef = useRef(new THREE.Plane(new THREE.Vector3(0, -1, 0), 0));
  const scan = useRef<THREE.Mesh>(null);
  const scanTex = useMemo(() => scanTextur(), []);
  useEffect(() => () => scanTex.dispose(), [scanTex]);
  const huelle = useRef({ unten: 0, oben: 1, breit: 1, aktiv: false });
  const boxRef = useRef(new THREE.Box3());
  const vermessen = (o: THREE.Object3D) => {
    const box = boxRef.current.setFromObject(o);
    const h = huelle.current;
    h.unten = box.min.y;
    h.oben = box.max.y;
    h.breit = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  };
  useEffect(() => {
    if (spot.current && spotZiel.current)
      spot.current.target = spotZiel.current;
  }, []);
  // Phase: steht · ab = altes löst sich auf · wartet = Scan pulsiert, bis das neue bereit ist
  // · auf = neues baut sich auf (Übergang ohne tote Zeit, Jonny 17.12.2026)
  const phase = useRef<"steht" | "ab" | "wartet" | "auf">("steht");
  const abVon = useRef(0);
  const t = useRef(1);
  const dreh = useRef(0);
  // Anfassen: Ziehen dreht das Produkt, beim Loslassen läuft es mit Schwung aus
  const schwung = useRef(0);
  const griff = useRef<{ x: number; t: number } | null>(null);
  const greifen = (e: { clientX: number }) => {
    if (!onGreifen) return;
    onGreifen();
    griff.current = { x: e.clientX, t: performance.now() };
    schwung.current = 0;
    const zieh = (ev: PointerEvent) => {
      const g = griff.current;
      if (!g) return;
      const dx = ev.clientX - g.x;
      const jetzt = performance.now();
      const w = dx * 0.012;
      dreh.current += w;
      schwung.current = w / Math.max(0.008, (jetzt - g.t) / 1000);
      griff.current = { x: ev.clientX, t: jetzt };
      if (halter.current) halter.current.rotation.y = dreh.current;
      invalidate();
    };
    const los = () => {
      griff.current = null;
      if (ruhig) schwung.current = 0;
      window.removeEventListener("pointermove", zieh);
      window.removeEventListener("pointerup", los);
      window.removeEventListener("pointercancel", los);
      invalidate();
    };
    window.addEventListener("pointermove", zieh);
    window.addEventListener("pointerup", los);
    window.addEventListener("pointercancel", los);
  };

  /** Auflösen sofort beginnen – nicht erst, wenn das neue Modell geladen ist */
  const abStarten = () => {
    if (phase.current === "ab" || phase.current === "wartet") return;
    if (!aktuell.current) {
      phase.current = "wartet";
      t.current = 0;
      return;
    }
    const hu = huelle.current;
    // läuft gerade ein Aufbau, löst es sich von dort aus auf – kein Sprung
    if (!hu.aktiv) {
      vermessen(aktuell.current);
      setzeSchnitt(aktuell.current, [schnittRef.current]);
      hu.aktiv = true;
      schnittRef.current.constant = hu.oben;
    }
    abVon.current = Math.min(hu.oben, schnittRef.current.constant);
    phase.current = "ab";
    t.current = 0;
  };

  useEffect(() => {
    if (!sku) return;
    let live = true;
    const zeit = window.setTimeout(() => {
      if (!ruhig) {
        abStarten();
        invalidate();
      }
      gltfLoader().load(
        modellPfad(sku),
        async (gltf) => {
          if (!live) {
            freigeben(gltf.scene);
            return;
          }
          faerbeRohling(gltf.scene, sku);
          const neu = einpassen(gltf.scene);
          if (ruhig) {
            leeren.current = false;
            setGezeigt((alt) => {
              if (alt) freigeben(alt);
              return neu;
            });
            aktuell.current = neu;
            phase.current = "steht";
            invalidate();
            return;
          }
          // verdeckt vorbereiten: Schnitt setzen, Shader übersetzen, Texturen hochladen –
          // sonst ruckelt das erste Bild des Aufbaus
          setzeSchnitt(neu, [schnittRef.current]);
          neu.traverse((x) => {
            const m = x as THREE.Mesh;
            if (!m.isMesh) return;
            (Array.isArray(m.material) ? m.material : [m.material]).forEach(
              (mat) =>
                Object.values(mat ?? {}).forEach((v) => {
                  if (v instanceof THREE.Texture) gl.initTexture(v);
                }),
            );
          });
          // synchron (nicht compileAsync): das Modell kann beim schnellen Blättern
          // freigegeben werden, während compileAsync noch im Hintergrund prüft
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
          if (!live) {
            freigeben(neu);
            return;
          }
          try {
            gl.compile(neu, kamera);
          } catch {}
          if (!live) {
            freigeben(neu);
            return;
          }
          leeren.current = false;
          // schnelles Blättern: ein noch wartendes Modell wird ersetzt, also freigeben
          if (naechstes.current) freigeben(naechstes.current);
          naechstes.current = neu;
          if (phase.current === "steht" || phase.current === "auf") abStarten();
          invalidate();
        },
        undefined,
        () => {
          // Modell fehlt (Netz, Datei): altes Produkt nicht unter falschem Namen stehen lassen
          if (!live) return;
          if (naechstes.current) freigeben(naechstes.current);
          naechstes.current = null;
          leeren.current = true;
          abStarten();
          invalidate();
        },
      );
    }, WARTE_MS);
    return () => {
      live = false;
      window.clearTimeout(zeit);
    };
    // abStarten liest nur Refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sku, ruhig, invalidate, gl, kamera]);

  // beim Verlassen alles freigeben
  const zuletzt = useRef<THREE.Group | null>(null);
  useEffect(() => {
    zuletzt.current = gezeigt;
  }, [gezeigt]);
  useEffect(
    () => () => {
      if (zuletzt.current) freigeben(zuletzt.current);
      if (naechstes.current) freigeben(naechstes.current);
    },
    [],
  );

  const geo = useMemo(
    () => ({
      // unsichtbare Bühne: weicher Lichtschein ohne Rand (Scheibe + Verlaufstextur)
      lichtring: new THREE.CircleGeometry(PODEST_R * 1.25, 64),
    }),
    [],
  );
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  const scanFolgen = (y: number, staerke: number) => {
    const m = scan.current;
    if (!m) return;
    m.visible = staerke > 0.01;
    m.position.y = y;
    const b = huelle.current.breit * 0.75;
    m.scale.set(b, b, 1);
    (m.material as THREE.MeshBasicMaterial).opacity = staerke;
  };

  useFrame((state, dt) => {
    // Schnittebenen brauchen lokales Clipping (einmalig)
    if (!state.gl.localClippingEnabled) state.gl.localClippingEnabled = true;
    const schnitt = schnittRef.current;
    const h = halter.current;
    if (!h) return;
    const d = Math.min(dt, 0.25);
    let weiter = false;
    // neues Modell verdeckt einsetzen: vorher vermessen und ganz abgeschnitten
    const tauschen = () => {
      const neu = naechstes.current;
      if (!neu) return;
      naechstes.current = null;
      h.scale.setScalar(1);
      h.position.y = 0;
      vermessen(neu);
      schnitt.constant = huelle.current.unten;
      setzeSchnitt(neu, [schnitt]);
      huelle.current.aktiv = true;
      aktuell.current = neu;
      setGezeigt((alt) => {
        if (alt) freigeben(alt);
        return neu;
      });
      phase.current = "auf";
      t.current = 0;
    };
    if (phase.current === "ab") {
      t.current = Math.min(1, t.current + d / 0.42);
      const x = t.current;
      const e = x * x * (3 - 2 * x); // weich an, weich aus
      const hu = huelle.current;
      // von oben nach unten auflösen, leicht zusammensinken
      schnitt.constant = abVon.current - (abVon.current - hu.unten) * e;
      h.scale.setScalar(1 - e * 0.06);
      scanFolgen(schnitt.constant, 0.55 + 0.45 * Math.sin(Math.PI * x));
      if (licht.current)
        licht.current.opacity = RUHE_SCHEIN + Math.sin(Math.PI * x) * 0.35;
      if (x >= 1) {
        if (naechstes.current) tauschen();
        else if (leeren.current) {
          leeren.current = false;
          aktuell.current = null;
          setGezeigt((alt) => {
            if (alt) freigeben(alt);
            return null;
          });
          phase.current = "steht";
          h.scale.setScalar(1);
          huelle.current.aktiv = false;
          scanFolgen(0, 0);
        } else {
          phase.current = "wartet";
          t.current = 0;
        }
      }
      weiter = true;
    } else if (phase.current === "wartet") {
      // Laden sichtbar machen: Scan atmet ruhig am Boden, bis das Modell bereit ist
      t.current += d;
      const hu = huelle.current;
      const puls = 0.5 + 0.5 * Math.sin(t.current * 4.2);
      scanFolgen(hu.aktiv ? hu.unten : 0.02, 0.35 + 0.35 * puls);
      if (licht.current)
        licht.current.opacity = RUHE_SCHEIN + 0.15 + 0.2 * puls;
      if (naechstes.current) tauschen();
      else if (leeren.current) {
        leeren.current = false;
        phase.current = "steht";
        scanFolgen(0, 0);
      }
      weiter = true;
    } else if (phase.current === "auf") {
      t.current = Math.min(1, t.current + d / 0.8);
      const x = t.current;
      // ease-out mit leichtem Überschwingen: der Champion setzt auf
      const e = 1 - Math.pow(1 - x, 3);
      const ueber = Math.sin(Math.PI * Math.min(1, x * 1.15)) * 0.04;
      const hu = huelle.current;
      // Waben-Scan fährt von unten nach oben, darunter steht das Produkt schon fertig
      schnitt.constant = hu.unten + (hu.oben - hu.unten) * e * 1.02;
      h.position.y = ueber * 0.5;
      h.scale.setScalar(0.96 + 0.04 * e);
      scanFolgen(schnitt.constant, Math.sin(Math.PI * Math.min(1, x * 1.05)));
      if (licht.current) licht.current.opacity = RUHE_SCHEIN + (1 - e) * 0.6;
      if (x >= 1) {
        phase.current = "steht";
        h.position.y = 0;
        h.scale.setScalar(1);
        if (aktuell.current) setzeSchnitt(aktuell.current, null);
        huelle.current.aktiv = false;
        scanFolgen(0, 0);
      }
      weiter = true;
    } else if (licht.current && licht.current.opacity > RUHE_SCHEIN) {
      // Ruhe: nur ein leiser Schein, kein Teller (Jonny 16.12.); Aufleuchten beim Wechsel
      licht.current.opacity = Math.max(RUHE_SCHEIN, licht.current.opacity - d);
      weiter = true;
    }
    // Schwung nach dem Loslassen klingt ab
    if (!griff.current && Math.abs(schwung.current) > 0.02) {
      dreh.current += schwung.current * d;
      schwung.current *= Math.exp(-d * 2.6);
      h.rotation.y = dreh.current;
      weiter = true;
    } else if (!griff.current) schwung.current = 0;
    // Champion dreht sich langsam, solange die Szene ohnehin läuft
    if (bewegt && !ruhig && !griff.current) {
      dreh.current += d * 0.35;
      h.rotation.y = dreh.current;
    }
    if (weiter) invalidate();
  });

  const y0 = PODEST_H * 0.55 + PODEST_H; // Oberkante Podest
  return (
    <group>
      {/* Jonny 16.12.2026: kein Podest mehr (Stufe, Platte, Goldrand) – das Produkt schwebt
          frei über dem Lichtring in Kategoriefarbe */}
      <mesh
        geometry={geo.lichtring}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, y0 - 0.015, 0]}
        raycast={() => null}
      >
        <meshBasicMaterial
          ref={licht}
          map={bodenSchein()}
          color={akzent}
          transparent
          opacity={RUHE_SCHEIN}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Pollenflug: leise in Ruhe, Schwarm in Blütenfarbe bei jedem Wechsel */}
      {bewegt && !ruhig && (
        <Pollen
          ausloeser={sku}
          akzent={akzent}
          bewegt={bewegt && !ruhig}
          boden={y0}
          hoehe={PRODUKT_GROESSE * 1.1}
        />
      )}
      {/* Spot zielt aufs Produkt (vorher auf den Weltursprung, also dahinter) */}
      <spotLight
        ref={spot}
        position={[0, 4.2, 1.6]}
        angle={0.42}
        penumbra={0.8}
        intensity={4.6}
        color="#fff1d6"
        distance={9}
        decay={1.2}
      />
      <object3D ref={spotZiel} position={[0, y0 + PRODUKT_GROESSE * 0.45, 0]} />
      {/* Hauptlicht schräg von vorn, warm */}
      <pointLight
        position={[0.9, y0 + PRODUKT_GROESSE * 0.9, 2.2]}
        intensity={8}
        distance={7}
        decay={1.4}
        color="#fff8ec"
      />
      {/* Konturlicht von hinten in Kategoriefarbe: goldener Rand um dunkle Stoffe */}
      <pointLight
        position={[-0.4, y0 + PRODUKT_GROESSE * 1.05, -1.3]}
        intensity={9}
        distance={5}
        decay={1.3}
        color={konturFarbe}
      />
      {onGreifen && (
        // unsichtbare Griff-Fläche um das Produkt
        <mesh
          position={[0, y0 + PRODUKT_GROESSE * 0.5, 0]}
          onPointerDown={(e) => greifen(e.nativeEvent)}
          onPointerOver={() => (document.body.style.cursor = "grab")}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <cylinderGeometry
            args={[PODEST_R, PODEST_R, PRODUKT_GROESSE * 1.1, 20]}
          />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
          />
        </mesh>
      )}
      <group position={[0, y0, 0]}>
        <group ref={halter}>{gezeigt && <primitive object={gezeigt} />}</group>
        {/* Scan-Rahmen in Welt-Höhe der Schnittebene (liegt flach, Waben-Sechseck) */}
        <mesh
          ref={scan}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          renderOrder={6}
          raycast={() => null}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={scanTex}
            color={akzent}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
