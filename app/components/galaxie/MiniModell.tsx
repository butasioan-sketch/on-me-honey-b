"use client";

// Mini-Modelle im Produktkreis (Jonny 16.12.2026): die nächsten Nachbarn des Champions sind
// echte 3D-Modelle statt blasser Foto-Medaillons. Sie drehen sich langsam, liegen auf einem
// Lichtschein in Kategoriefarbe und sind antippbar. Geladene Modelle teilen Geometrie und
// Material über einen kleinen Zwischenspeicher (älteste fliegen raus, sie sind dann längst
// nicht mehr im Bild).
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { modellPfad } from "@/lib/catalog/modell-pfad";
import { faerbeRohling } from "@/lib/catalog/rohling-farbe";
import { freigeben, gltfLoader } from "./Mittelbuehne";

/** Größte Kante eines Mini-Modells (Medaillon-Einheiten, Münze hat Radius 0,58) */
const MINI = 1.15;
const SPEICHER = 14;
const speicher = new Map<string, Promise<THREE.Object3D | null>>();
const fertig = new Map<string, THREE.Object3D>();
// Handy-Messung 17.12.2026: beim Kategoriewechsel luden bis zu 8 Bahn-Modelle zugleich und
// luden alle Texturen im selben Bild hoch → 20–48 Ruckler. Jetzt: eins nach dem anderen,
// Texturen je ein Bild auseinander hochladen, Shader vorab übersetzen.
let renderer: THREE.WebGLRenderer | null = null;
let kamera: THREE.Camera | null = null;
let kette: Promise<unknown> = Promise.resolve();
function setzeRenderer(gl: THREE.WebGLRenderer, cam: THREE.Camera) {
  renderer = gl;
  kamera = cam;
}
const naechstesBild = () =>
  new Promise<void>((r) => requestAnimationFrame(() => r()));

async function vorbereiten(o: THREE.Object3D) {
  const gl = renderer;
  if (!gl) return;
  const texturen = new Set<THREE.Texture>();
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) =>
      Object.values(mat ?? {}).forEach((v) => {
        if (v instanceof THREE.Texture) texturen.add(v);
      }),
    );
  });
  for (const t of texturen) {
    await naechstesBild();
    gl.initTexture(t);
  }
  // synchron übersetzen: compileAsync prüft später im Hintergrund und stürzt ab, wenn das
  // Modell beim schnellen Blättern schon freigegeben ist (Handy 17.12.: „reading 'isReady'“)
  if (kamera) {
    await naechstesBild();
    try {
      gl.compile(o, kamera);
    } catch {}
  }
}

function lade(sku: string): Promise<THREE.Object3D | null> {
  const da = speicher.get(sku);
  if (da) {
    // zuletzt benutzt ans Ende
    speicher.delete(sku);
    speicher.set(sku, da);
    return da;
  }
  const p = (kette = kette.then(
    () =>
      new Promise<THREE.Object3D | null>((ok) => {
        gltfLoader().load(
          modellPfad(sku),
          (gltf) => {
            const szene = gltf.scene;
            faerbeRohling(szene, sku);
            const box = new THREE.Box3().setFromObject(szene);
            const g = new THREE.Vector3();
            const c = new THREE.Vector3();
            box.getSize(g);
            box.getCenter(c);
            const k = MINI / Math.max(g.x, g.y, g.z, 1e-6);
            szene.scale.multiplyScalar(k);
            szene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
            const huelle = new THREE.Group();
            huelle.add(szene);
            fertig.set(sku, huelle);
            vorbereiten(huelle).then(
              () => ok(huelle),
              () => ok(huelle),
            );
          },
          undefined,
          () => ok(null),
        );
      }),
  )) as Promise<THREE.Object3D | null>;
  speicher.set(sku, p);
  while (speicher.size > SPEICHER) {
    const alt = speicher.keys().next().value as string;
    speicher.delete(alt);
    const o = fertig.get(alt);
    fertig.delete(alt);
    if (o) freigeben(o);
  }
  return p;
}

/** Vorladen (z. B. die übernächsten Nachbarn), ohne etwas zu zeigen */
export function miniVorladen(sku: string) {
  void lade(sku);
}

export function MiniModell({
  sku,
  bewegt,
  phase,
  onGeladen,
  onClick,
}: {
  sku: string;
  bewegt: boolean;
  /** Startwinkel, damit nicht alle Nachbarn gleich stehen */
  phase: number;
  onGeladen: (ok: boolean) => void;
  onClick: () => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const cam = useThree((s) => s.camera);
  const [vorlage, setVorlage] = useState<THREE.Object3D | null>(
    () => fertig.get(sku) ?? null,
  );
  const dreh = useRef<THREE.Group>(null);
  useEffect(() => {
    let live = true;
    setzeRenderer(gl, cam);
    lade(sku).then((o) => {
      if (!live) return;
      setVorlage(o);
      onGeladen(!!o);
      invalidate();
    });
    return () => {
      live = false;
    };
  }, [sku, onGeladen, invalidate, gl, cam]);
  // Klon teilt Geometrie/Material mit der Vorlage (nicht einzeln freigeben)
  const klon = useMemo(() => vorlage?.clone(true) ?? null, [vorlage]);
  useFrame((_, dt) => {
    const g = dreh.current;
    if (!g) return;
    if (bewegt) g.rotation.y += Math.min(dt, 0.05) * 0.45;
  });
  if (!klon) return null;
  return (
    <group
      ref={dreh}
      rotation={[0, phase, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <primitive object={klon} />
    </group>
  );
}
