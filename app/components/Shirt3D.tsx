"use client";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Bounds,
  useGLTF,
  useTexture,
  Html,
  ContactShadows,
} from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { getDecalDimensions, getDecalPosition } from "@/lib/print-position";
import { baueDruckGeometrie, szenenBox } from "@/lib/druck-decal";
import { getViewerAspect } from "@/lib/print-spec";
import {
  getAtelierModelPath,
  getProductByShopId,
} from "@/lib/catalog/families";

interface PrintData {
  id?: string;
  src: string;
  x: number;
  y: number;
  scale: number;
}
interface Shirt3DProps {
  frontPrint?: PrintData[];
  backPrint?: PrintData[];
  shirtColor?: string;
  enableTouch?: boolean;
  productId?: string;
  /** Direktes GLB (z. B. /models/sku/051-v1.glb) statt Auflösung über die Shop-ID. */
  modelPath?: string;
  /** Welche Seite zur Kamera zeigt, solange nicht automatisch gedreht wird. */
  facing?: "front" | "back";
  autoRotate?: boolean;
  /** Ebene, die gerade hochgeladen wurde: sie „landet“ mit Effekt auf dem Produkt */
  landeId?: string | null;
  /** Meldet, wie viele Motive tatsächlich mit geladener Textur auf dem Modell liegen */
  onPrintCount?: (n: number) => void;
}

/** „Bewegung reduzieren“ des Systems (WCAG 2.3.3) */
function useRuhig(): boolean {
  const [ruhig, setRuhig] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!m) return;
    const set = () => setRuhig(m.matches);
    set();
    m.addEventListener?.("change", set);
    return () => m.removeEventListener?.("change", set);
  }, []);
  return ruhig;
}

const weich = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// The original shop meshes use the legacy tint. Calibrated SKU models carry their own materials.
function makeWhiteMaterial(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.55, // Optimized for best reflections while maintaining fabric feel
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.6, // Subtle environment reflections
  });
}

function CustomerPrint({
  mesh,
  wurzel,
  print,
  front,
  productId,
  layerIndex = 0,
  landen = false,
  ruhig = false,
  onGemalt,
}: {
  mesh: THREE.Mesh;
  /** Szenenwurzel des Modells: der Druck wird in ihrem Raum aus Kamerasicht projiziert */
  wurzel: THREE.Object3D;
  print: PrintData;
  front: boolean;
  productId: string;
  layerIndex?: number;
  /** frisch hochgeladen: Motiv fliegt auf die Druckfläche und leuchtet kurz auf */
  landen?: boolean;
  ruhig?: boolean;
  onGemalt?: (key: string, da: boolean) => void;
}) {
  const tex = useTexture(print.src);
  const invalidate = useThree((st) => st.invalidate);
  const schluessel = print.id ?? `${front ? "f" : "b"}-${layerIndex}`;
  const decalMat = useRef<THREE.MeshStandardMaterial>(null);
  const flieger = useRef<THREE.Mesh>(null);
  const fliegerMat = useRef<THREE.MeshBasicMaterial>(null);
  // beim Einhängen festgelegt: landet dieses Motiv (dann startet es unsichtbar)?
  const [faellt] = useState(() => landen && !ruhig);
  const lauf = useRef(faellt ? 0 : 1);
  // frameloop "demand": steht das Modell still, zeichnet ohne Anstoß niemand ein Bild –
  // das Motiv bliebe unsichtbar (Kontaktbogen 13.12.: 55 kleine Produkte). Beim Einhängen anstoßen.
  useEffect(() => {
    invalidate();
  }, [invalidate]);

  useEffect(() => {
    if (tex) {
      // eslint-disable-next-line react-hooks/immutability
      tex.anisotropy = 8;
    }
  }, [tex]);

  const { pos, size, geo } = useMemo(() => {
    // Platzierung wie bisher am Hauptmesh, aber im Szenenraum (gedrehte Knoten zählen mit)
    const bb = szenenBox(wurzel, mesh);
    const c = new THREE.Vector3();
    bb.getCenter(c);
    const s = new THREE.Vector3();
    bb.getSize(s);
    const ganz = new THREE.Box3().setFromObject(wurzel);
    const gc = new THREE.Vector3();
    const gs = new THREE.Vector3();
    ganz.getCenter(gc);
    ganz.getSize(gs);
    const side = front ? "front" : "back";
    const transform = { scale: print.scale || 1, x: print.x, y: print.y };
    const { w, h } = getDecalDimensions(
      { x: s.x, y: s.y, z: s.z },
      side,
      transform,
      productId,
    );
    const position = getDecalPosition(
      { x: c.x, y: c.y, z: c.z },
      { x: s.x, y: s.y, z: s.z },
      side,
      transform,
      front,
      productId,
    );
    // Projektion über die volle Tiefe des Produkts; nur zur Kamera zeigende Flächen bleiben
    // (lib/druck-decal.ts). Vorher 55 % Tiefe am Hauptmesh → 55 Produkte ohne sichtbares Motiv.
    const geo = baueDruckGeometrie(wurzel, {
      mitte: [position[0], position[1], gc.z],
      groesse: [w, h, gs.z * 1.2 + 1e-3],
      vorne: front,
    });
    // Flieger landet auf der Oberfläche des Produkts
    position[2] = gc.z + (front ? 1 : -1) * (gs.z / 2 + layerIndex * 0.0015);
    return {
      pos: position,
      size: [w, h, gs.z] as [number, number, number],
      geo,
    };
  }, [
    mesh,
    wurzel,
    print.x,
    print.y,
    print.scale,
    front,
    productId,
    layerIndex,
  ]);
  useEffect(() => () => geo?.dispose(), [geo]);
  // Prüfsignal: Textur geladen (useTexture suspendiert bis dahin) UND die Druckgeometrie trifft
  // sichtbare, zur Kamera zeigende Flächen. Ohne Treffer zählt das Motiv nicht als aufgebracht.
  useEffect(() => {
    if (!geo) return;
    onGemalt?.(schluessel, true);
    return () => onGemalt?.(schluessel, false);
  }, [onGemalt, schluessel, geo]);

  // Landen (Jonny 13.12.2026): das Motiv schwebt vor dem Produkt, gleitet auf die Druckfläche,
  // setzt sich mit leichtem Nachschwingen und leuchtet einmal auf. 1,1 s, bei „Bewegung
  // reduzieren“ sofort fertig. Das Decal selbst wird nicht skaliert (DecalGeometry wäre teuer).
  useFrame((_, dt) => {
    if (lauf.current >= 1) return;
    lauf.current = Math.min(1, lauf.current + Math.min(dt, 0.05) / 1.1);
    const t = lauf.current;
    const flug = weich(t / 0.6); // 0…0.6: Anflug
    const f = flieger.current;
    if (f) {
      const n = front ? 1 : -1;
      const abstand = (1 - flug) * Math.max(size[0], size[1]) * 1.4;
      f.position.set(
        pos[0],
        pos[1] + (1 - flug) * size[1] * 0.25,
        pos[2] + n * abstand,
      );
      // leichtes Überschwingen beim Aufsetzen
      const k =
        1 +
        (1 - flug) * 0.5 -
        Math.sin(Math.PI * weich((t - 0.55) / 0.3)) * 0.04;
      f.scale.set(size[0] * k, size[1] * k, 1);
      f.visible = t < 0.72;
    }
    if (fliegerMat.current)
      fliegerMat.current.opacity = 1 - weich((t - 0.5) / 0.22);
    const m = decalMat.current;
    if (m) {
      m.opacity = weich((t - 0.45) / 0.25);
      // Aufleuchten beim Aufsetzen, dann auf normal abklingen
      m.emissiveIntensity = 0.9 * Math.sin(Math.PI * weich((t - 0.55) / 0.45));
    }
    invalidate();
  });

  return (
    <>
      {geo && (
        <mesh
          geometry={geo}
          userData={{ druck: true }}
          renderOrder={2 + layerIndex}
        >
          <meshStandardMaterial
            ref={decalMat}
            map={tex}
            emissiveMap={tex}
            emissive="#ffffff"
            emissiveIntensity={0}
            opacity={faellt ? 0 : 1}
            transparent
            polygonOffset
            polygonOffsetFactor={-10 - layerIndex}
            depthWrite={false}
            roughness={0.6}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {faellt && (
        <mesh
          ref={flieger}
          rotation={[0, front ? 0 : Math.PI, 0]}
          renderOrder={10}
          visible={false}
        >
          <planeGeometry />
          <meshBasicMaterial
            ref={fliegerMat}
            map={tex}
            transparent
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </>
  );
}

function GarmentModel({
  modelPath,
  productId,
  frontPrint,
  backPrint,
  shirtColor = "#ffffff",
  preserveMaterials,
  landeId,
  onPrintCount,
  ruhig,
}: Shirt3DProps & {
  modelPath: string;
  productId: string;
  preserveMaterials: boolean;
  ruhig: boolean;
}) {
  // Zählt Motive, deren Textur geladen ist und die als Decal am Modell hängen (Prüfsignal)
  const gemalt = useRef(new Set<string>());
  const melde = useRef(onPrintCount);
  useEffect(() => {
    melde.current = onPrintCount;
  });
  const onGemalt = React.useCallback((key: string, da: boolean) => {
    if (da) gemalt.current.add(key);
    else gemalt.current.delete(key);
    melde.current?.(gemalt.current.size);
  }, []);
  const { scene: source } = useGLTF(modelPath, "/draco/gltf/");
  const scene = useMemo(() => source.clone(true), [source]);
  // Bei frameloop="demand" (Modell steht still) zeichnet die Szene nur auf Anforderung neu
  const invalidateFrame = useThree((st) => st.invalidate);
  const [decalMesh, setDecalMesh] = useState<THREE.Mesh | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Entrance animation
    const timer = setTimeout(() => setVisible(true), 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let bestMesh: THREE.Mesh | null = null;
    let bestCount = 0;
    // Vorderansicht (Breite × Höhe im Szenenraum) je Mesh, für die Bezugsflächen-Prüfung unten
    const flaechen = new Map<THREE.Mesh, number>();
    const matTemplate = preserveMaterials
      ? null
      : makeWhiteMaterial(shirtColor);
    const tinted: THREE.Material[] = [];

    scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh;
      if (!m.geometry) return;

      if (
        !m.geometry.attributes.normal ||
        m.geometry.attributes.normal.count === 0
      ) {
        m.geometry.computeVertexNormals();
      }

      if (matTemplate) m.material = matTemplate;
      else {
        // Kalibrierte SKU-Modelle behalten Texturen; nur die Grundfarbe folgt der Rohlingfarbe.
        // Originalmaterial einmal sichern, damit Weiß nach Schwarz wieder das Original zeigt.
        if (!m.userData.originalMaterial)
          m.userData.originalMaterial = m.material;
        const original = m.userData.originalMaterial as
          | THREE.Material
          | THREE.Material[];
        if (shirtColor.toLowerCase() === "#ffffff") {
          m.material = original;
        } else {
          const tint = (mat: THREE.Material) => {
            const c = mat.clone() as THREE.MeshStandardMaterial;
            if (c.color) c.color.set(shirtColor);
            tinted.push(c);
            return c;
          };
          m.material = Array.isArray(original)
            ? original.map(tint)
            : tint(original);
        }
      }
      m.castShadow = true;
      m.receiveShadow = true;

      const count = m.geometry.attributes.position?.count ?? 0;
      const sb = szenenBox(scene, m);
      flaechen.set(m, (sb.max.x - sb.min.x) * (sb.max.y - sb.min.y));
      if (count > bestCount) {
        bestMesh = m;
        bestCount = count;
      }
    });

    invalidateFrame(); // Farbwechsel sofort sichtbar, auch ohne Drehung
    // Bezugsfläche: das Mesh mit den meisten Ecken – außer es ist von vorn kaum zu sehen
    // (< 40 %: Buchrücken 092, Holzsockel 091 mit 25,6 %, Lanyard-Band 048). Dann die größte
    // Vorderansicht. Zwischen 25 und 60 % liegt sonst kein Modell (Messung 13.12.).
    if (bestMesh) {
      let groesste: THREE.Mesh | null = null;
      let gf = 0;
      flaechen.forEach((f, m) => {
        if (f > gf) {
          gf = f;
          groesste = m;
        }
      });
      if (groesste && (flaechen.get(bestMesh) ?? 0) < 0.4 * gf)
        bestMesh = groesste;
    }
    if (bestMesh) {
      const b = bestMesh as THREE.Mesh;
      b.geometry.computeBoundingBox();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDecalMesh(b);
    }
    return () => {
      matTemplate?.dispose();
      tinted.forEach((t) => t.dispose()); // eingefärbte Kopien freigeben (kein Speicherleck)
    };
  }, [scene, shirtColor, productId, preserveMaterials, invalidateFrame]);

  return (
    <group>
      <primitive object={scene} />
      {decalMesh &&
        visible &&
        createPortal(
          <>
            {(frontPrint || []).map((p, i) => (
              <CustomerPrint
                key={p.id ?? `front-${i}`}
                mesh={decalMesh}
                wurzel={scene}
                print={p}
                front
                productId={productId}
                layerIndex={i}
                landen={!!landeId && p.id === landeId}
                ruhig={ruhig}
                onGemalt={onGemalt}
              />
            ))}
            {(backPrint || []).map((p, i) => (
              <CustomerPrint
                key={p.id ?? `back-${i}`}
                mesh={decalMesh}
                wurzel={scene}
                print={p}
                front={false}
                productId={productId}
                layerIndex={i}
                landen={!!landeId && p.id === landeId}
                ruhig={ruhig}
                onGemalt={onGemalt}
              />
            ))}
          </>,
          scene,
        )}
    </group>
  );
}

function ModelLoadingSkeleton({ productId }: { productId: string }) {
  return (
    <Html fullscreen>
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "55%",
            aspectRatio: getViewerAspect(productId),
            borderRadius: "16px",
            background: "rgba(255,255,255,0.06)",
            animation: "plt-glb-pulse 1.3s ease-in-out infinite",
          }}
        />
      </div>
    </Html>
  );
}

/**
 * Framing (Jonny 23.07.2026): beide Meshes jetzt über make-shop-glb
 * unit-scale + Origin-zentriert (siehe scripts/make-shop-glb.sh) — Tee und
 * Shorts teilen sich deshalb dieselbe Kamera statt Sonderwegen pro Produkt.
 */
function getCamera(productId: string) {
  if (productId === "2") {
    // Shorts - weiter weg, größerer Zoom-Range
    return {
      cameraPos: [0, 0.05, 1.9] as [number, number, number],
      orbitTarget: [0, 0, 0] as [number, number, number],
      minDistance: 0.7,
      maxDistance: 4.5,
      fov: 38,
    };
  }
  // Default: T-Shirt - näher, engerer Frame
  return {
    cameraPos: [0, 0.05, 1.7] as [number, number, number],
    orbitTarget: [0, 0, 0] as [number, number, number],
    minDistance: 0.5,
    maxDistance: 4.0,
    fov: 40,
  };
}

/** Software-Rendering (kein GPU, z. B. SwiftShader/llvmpipe): dort kostet die Umgebung Sekunden. */
function isSoftwareRenderer(gl: THREE.WebGLRenderer): boolean {
  try {
    const ctx = gl.getContext();
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    const name = String(
      ext
        ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : ctx.getParameter(ctx.RENDERER),
    );
    return /swiftshader|llvmpipe|software|softpipe/i.test(name);
  } catch {
    return false;
  }
}

/**
 * Studio-Umgebung für realistische Reflexionen (prozedural, keine externe HDR-Datei → CSP-konform).
 * Wird erst im Leerlauf nach dem ersten Bild erzeugt (blockiert sonst beim Laden den Hauptthread)
 * und auf Software-Renderern ausgelassen. onReady schaltet das Umgebungslicht passend um.
 */
function StudioEnvironment({ onReady }: { onReady: (ready: boolean) => void }) {
  const gl = useThree((st) => st.gl);
  const get = useThree((st) => st.get);
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    if (isSoftwareRenderer(gl)) return;
    let env: THREE.Texture | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    const scene = get().scene; // three.js-Szene ist ein veränderliches Objekt, kein React-State
    const build = () => {
      pmrem = new THREE.PMREMGenerator(gl);
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = env;
      scene.environmentIntensity = 0.85;
      onReady(true);
      invalidate();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const id = w.requestIdleCallback
      ? w.requestIdleCallback(build, { timeout: 2500 })
      : window.setTimeout(build, 800);
    return () => {
      if (w.cancelIdleCallback) w.cancelIdleCallback(id);
      else window.clearTimeout(id);
      if (env) {
        scene.environment = null;
        env.dispose();
      }
      pmrem?.dispose();
      onReady(false);
    };
  }, [gl, get, invalidate, onReady]);
  return null;
}

/**
 * Dreht das MODELL (nicht die Kamera): beim 360°-Drehen kontinuierlich, sonst exakt
 * Vorder- bzw. Rückseite zur Kamera. Bei jedem Seitenwechsel wird auch die Kamera
 * auf die Frontalansicht zurückgesetzt, damit „Vorderseite/Rückseite" immer stimmt.
 */
function SideGroup({
  facing,
  spinning,
  ruhig,
  children,
}: {
  facing: "front" | "back";
  spinning: boolean;
  ruhig: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  // Auftritt: die ersten Bilder unsichtbar in Frontstellung (Bounds passt die Kamera dort ein),
  // dann dreht das Produkt aus 50° Schrägsicht in die Front. Seitenwechsel: gedämpft statt hart.
  const auftritt = useRef(ruhig ? -1 : 0);
  const ziel = useRef(facing === "back" ? Math.PI : 0);
  const controls = useThree((st) => st.controls) as unknown as {
    setAzimuthalAngle?: (a: number) => void;
    setPolarAngle?: (a: number) => void;
    update?: () => void;
  } | null;
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    if (spinning || !ref.current) return;
    const g = ref.current;
    const z = facing === "back" ? Math.PI : 0;
    // kürzester Weg vom aktuellen Winkel (nach dem 360°-Drehen beliebig groß)
    const jetzt = g.rotation.y;
    const d =
      ((((z - jetzt) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    ziel.current = jetzt + d;
    if (ruhig) g.rotation.y = ziel.current;
    controls?.setAzimuthalAngle?.(0);
    controls?.setPolarAngle?.(Math.PI / 2 - 0.05);
    controls?.update?.();
    invalidate();
  }, [facing, spinning, controls, invalidate, ruhig]);
  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    if (auftritt.current >= 0 && auftritt.current < 3) {
      // Bild 0–2: unsichtbar, damit Bounds in Frontstellung einpasst
      g.visible = false;
      auftritt.current += 1;
      if (auftritt.current === 3) {
        g.rotation.y = ziel.current - 0.9;
        g.position.y = -0.04;
        g.visible = true;
      }
      invalidate();
      return;
    }
    if (spinning) {
      g.rotation.y += delta * 0.9;
      return;
    }
    const k = ruhig ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 5.5);
    g.rotation.y += (ziel.current - g.rotation.y) * k;
    g.position.y += (0 - g.position.y) * k;
    if (
      Math.abs(ziel.current - g.rotation.y) > 1e-4 ||
      Math.abs(g.position.y) > 1e-4
    )
      invalidate();
  });
  return <group ref={ref}>{children}</group>;
}

export default function Shirt3D({
  enableTouch = true,
  modelPath: modelOverride,
  facing = "front",
  autoRotate = true,
  ...props
}: Shirt3DProps) {
  const ruhig = useRuhig();
  const requestedId = props.productId;
  const record =
    requestedId && !modelOverride ? getProductByShopId(requestedId) : null;
  const modelPath =
    modelOverride ?? (record ? getAtelierModelPath(record) : null);
  const preserveMaterials = !!modelOverride || !!record?.atelierModel;
  // setEnvReady ist stabil (useState) → StudioEnvironment-Effekt läuft nicht bei jedem Render neu
  const [envReady, setEnvReady] = useState(false);
  // Ohne GPU (Software-Rendering, schwache Geräte) kostet jedes Bild mit Schattenkarte +
  // Kontaktschatten über 1 s Hauptthread (Lighthouse 24.11.: TBT 11 s mobil). Dort ohne Schatten.
  const [lowPower, setLowPower] = useState(false);

  if (!requestedId || !modelPath) {
    return (
      <p
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          color: "#a0a0a0",
        }}
      >
        3D-Modell nicht verfügbar
      </p>
    );
  }

  const productId = requestedId;
  const cam = getCamera(productId);

  return (
    <Canvas
      shadows={!lowPower}
      camera={{ position: cam.cameraPos, fov: cam.fov }}
      dpr={lowPower ? 1 : [1, 1.5]}
      onCreated={({ gl }) => setLowPower(isSoftwareRenderer(gl))}
      frameloop={autoRotate ? "always" : "demand"}
      style={{ width: "100%", height: "100%", background: "transparent" }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
      }}
    >
      <Suspense fallback={<ModelLoadingSkeleton productId={productId} />}>
        <StudioEnvironment onReady={setEnvReady} />
        {/* Mit Studio-Umgebung genügt wenig Grundlicht; ohne (Software-Rendering) wie bisher heller */}
        <ambientLight intensity={envReady ? 0.25 : 0.75} />
        <directionalLight
          position={[2.5, 4, 3]}
          intensity={1.2}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-far={15}
          shadow-camera-left={-3}
          shadow-camera-right={3}
          shadow-camera-top={3}
          shadow-camera-bottom={-3}
          shadow-bias={-0.0001}
        />
        <directionalLight position={[-2.5, 2, -2]} intensity={0.5} />
        <directionalLight position={[0, 1, 4]} intensity={0.4} />

        {preserveMaterials ? (
          <Bounds fit clip margin={1.2}>
            <SideGroup facing={facing} spinning={autoRotate} ruhig={ruhig}>
              <GarmentModel
                {...props}
                modelPath={modelPath}
                productId={productId}
                preserveMaterials
                ruhig={ruhig}
              />
            </SideGroup>
          </Bounds>
        ) : (
          // Auch die Shop-Modelle automatisch einpassen (vorher feste Kamera: Tee im
          // quadratischen Viewer unten abgeschnitten).
          <Bounds fit clip margin={1.15}>
            <SideGroup facing={facing} spinning={autoRotate} ruhig={ruhig}>
              <GarmentModel
                {...props}
                modelPath={modelPath}
                productId={productId}
                preserveMaterials={false}
                ruhig={ruhig}
              />
            </SideGroup>
          </Bounds>
        )}

        {/* Weiche Kontaktschatten (rendern die Szene pro Bild erneut) – nur mit GPU */}
        {!lowPower && (
          <ContactShadows
            position={[0, -0.85, 0]}
            opacity={0.3}
            scale={3}
            blur={2}
            far={2}
          />
        )}
        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={cam.minDistance}
          maxDistance={cam.maxDistance}
          autoRotate={false}
          target={cam.orbitTarget}
          enableRotate={enableTouch}
          enableZoom={enableTouch}
          enableDamping={!lowPower}
          dampingFactor={0.05}
        />
      </Suspense>
    </Canvas>
  );
}

// Kein Vorladen aller Modelle beim Import: jede Seite lädt nur ihr eigenes GLB.
