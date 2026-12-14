"use client";
/**
 * Mittelbühne (Jonny 14.12.2026): Wo früher Logo und Sonne standen, steht jetzt das Produkt,
 * das gerade vorn ist – auf einem Podest aus Marmor und Gold, wie ein Champion in der Arena.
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
import { modellPfad } from "@/lib/catalog/modell-pfad";

const PODEST_R = 0.78;
const PODEST_H = 0.14;
/** Größte Kante des Produkts auf der Bühne (Szeneneinheiten) */
const PRODUKT_GROESSE = 1.35;
const WARTE_MS = 280;

let loader: GLTFLoader | null = null;
function gltfLoader(): GLTFLoader {
  if (loader) return loader;
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/gltf/");
  loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return loader;
}

function freigeben(o: THREE.Object3D) {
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
}: {
  sku: string | null;
  ruhig: boolean;
  bewegt: boolean;
  akzent: string;
}) {
  const invalidate = useThree((s) => s.invalidate);
  // gezeigtes Modell und das, das gerade nachkommt
  const [gezeigt, setGezeigt] = useState<THREE.Group | null>(null);
  const naechstes = useRef<THREE.Group | null>(null);
  const halter = useRef<THREE.Group>(null);
  const licht = useRef<THREE.MeshBasicMaterial>(null);
  // Phase: 0 = steht, "ab" = versinkt, "auf" = fährt hoch
  const phase = useRef<"steht" | "ab" | "auf">("steht");
  const t = useRef(1);
  const dreh = useRef(0);

  useEffect(() => {
    if (!sku) return;
    let live = true;
    const zeit = window.setTimeout(() => {
      gltfLoader().load(
        modellPfad(sku),
        (gltf) => {
          if (!live) {
            freigeben(gltf.scene);
            return;
          }
          naechstes.current = einpassen(gltf.scene);
          // altes Modell versinkt erst, dann kommt das neue
          phase.current = ruhig ? "auf" : "ab";
          t.current = ruhig ? 1 : 0;
          if (ruhig || !halter.current?.children.length) {
            phase.current = "auf";
            t.current = ruhig ? 1 : 0;
            setGezeigt((alt) => {
              if (alt) freigeben(alt);
              return naechstes.current;
            });
            naechstes.current = null;
          }
          invalidate();
        },
        undefined,
        () => {
          /* Modell fehlt: Podest bleibt ohne Produkt stehen */
        },
      );
    }, WARTE_MS);
    return () => {
      live = false;
      window.clearTimeout(zeit);
    };
  }, [sku, ruhig, invalidate]);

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
      podest: new THREE.CylinderGeometry(
        PODEST_R,
        PODEST_R * 1.08,
        PODEST_H,
        64,
      ),
      stufe: new THREE.CylinderGeometry(
        PODEST_R * 1.22,
        PODEST_R * 1.3,
        PODEST_H * 0.55,
        64,
      ),
      rand: new THREE.TorusGeometry(PODEST_R * 1.01, 0.018, 8, 96),
      lichtring: new THREE.RingGeometry(PODEST_R * 1.35, PODEST_R * 1.6, 96),
    }),
    [],
  );
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  useFrame((_, dt) => {
    const h = halter.current;
    if (!h) return;
    const d = Math.min(dt, 0.25);
    let weiter = false;
    if (phase.current === "ab") {
      t.current = Math.min(1, t.current + d / 0.35);
      const x = t.current;
      h.position.y = -x * x * PRODUKT_GROESSE * 1.1;
      h.scale.setScalar(1 - x * 0.3);
      if (x >= 1 && naechstes.current) {
        const neu = naechstes.current;
        naechstes.current = null;
        setGezeigt((alt) => {
          if (alt) freigeben(alt);
          return neu;
        });
        phase.current = "auf";
        t.current = 0;
      }
      weiter = true;
    } else if (phase.current === "auf") {
      t.current = Math.min(1, t.current + d / 0.75);
      const x = t.current;
      // ease-out mit leichtem Überschwingen: der Champion setzt auf
      const e = 1 - Math.pow(1 - x, 3);
      const ueber = Math.sin(Math.PI * Math.min(1, x * 1.15)) * 0.04;
      h.position.y = (e - 1) * PRODUKT_GROESSE * 1.1 + ueber;
      h.scale.setScalar(0.7 + e * 0.3);
      if (licht.current) licht.current.opacity = 0.25 + (1 - e) * 0.75;
      if (x >= 1) {
        phase.current = "steht";
        h.position.y = 0;
        h.scale.setScalar(1);
      }
      weiter = true;
    } else if (licht.current && licht.current.opacity > 0.25) {
      licht.current.opacity = Math.max(0.25, licht.current.opacity - d);
      weiter = true;
    }
    // Champion dreht sich langsam, solange die Szene ohnehin läuft
    if (bewegt && !ruhig) {
      dreh.current += d * 0.35;
      h.rotation.y = dreh.current;
    }
    if (weiter) invalidate();
  });

  const y0 = PODEST_H * 0.55 + PODEST_H; // Oberkante Podest
  return (
    <group>
      {/* Stufe + Podest aus Marmor, Goldrand, Lichtring in Kategoriefarbe */}
      <mesh geometry={geo.stufe} position={[0, (PODEST_H * 0.55) / 2, 0]}>
        <meshStandardMaterial color="#d9cdb6" roughness={0.4} />
      </mesh>
      <mesh
        geometry={geo.podest}
        position={[0, PODEST_H * 0.55 + PODEST_H / 2, 0]}
        receiveShadow
      >
        <meshStandardMaterial color="#efe8da" roughness={0.25} />
      </mesh>
      <mesh
        geometry={geo.rand}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, y0, 0]}
      >
        <meshStandardMaterial color="#d4af37" metalness={1} roughness={0.3} />
      </mesh>
      <mesh
        geometry={geo.lichtring}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, 0]}
      >
        <meshBasicMaterial
          ref={licht}
          color={akzent}
          transparent
          opacity={0.25}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <spotLight
        position={[0, 4.2, 1.2]}
        angle={0.38}
        penumbra={0.8}
        intensity={2.2}
        color="#ffe2a8"
        distance={9}
        decay={1.2}
      />
      <group position={[0, y0, 0]}>
        <group ref={halter}>{gezeigt && <primitive object={gezeigt} />}</group>
      </group>
    </group>
  );
}
