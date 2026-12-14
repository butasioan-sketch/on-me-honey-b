"use client";
/**
 * Arena (Jonny 14.12.2026): „wie eine runde Arena von Rom in ihren besten Zeiten“.
 * Das Produkt steht als Champion auf einem Podest aus Marmor und Gold in der Mitte, ringsum
 * steigen drei Ränge mit Bögen und Säulen auf, die Arkaden leuchten warm wie im Abendlicht,
 * darüber der Sternenhimmel der Startseiten-Galaxie.
 *
 * Leistung: alles prozedural, Säulen und Bögen je Rang als InstancedMesh (wenige Draw-Calls),
 * eine Bodentextur aus einem Canvas. Auf schwachen Rechnern (lowPower) nur ein Rang, keine
 * Sterne, kein Spot. Animiert wird nur der Auftritt (ca. 1,8 s), danach steht die Szene still
 * (frameloop "demand" des Viewers bleibt erhalten).
 */
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import * as THREE from "three";

const GOLD = "#d4af37";
const TRAVERTIN = "#d9c6a2";
const MARMOR = "#efe8da";

function bodenTextur(): THREE.CanvasTexture {
  const n = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const m = n / 2;
  // Sand: warm, zur Mitte heller (Licht fällt auf das Podest)
  const sand = g.createRadialGradient(m, m, n * 0.05, m, m, m);
  sand.addColorStop(0, "#e6cf9f");
  sand.addColorStop(0.55, "#c9a56e");
  sand.addColorStop(1, "#7a5a34");
  g.fillStyle = sand;
  g.fillRect(0, 0, n, n);
  // feines Korn
  const korn = g.getImageData(0, 0, n, n);
  for (let i = 0; i < korn.data.length; i += 4) {
    const r = (Math.random() - 0.5) * 18;
    korn.data[i] += r;
    korn.data[i + 1] += r;
    korn.data[i + 2] += r * 0.8;
  }
  g.putImageData(korn, 0, 0);
  // goldene Intarsien: zwei Ringe und eine 16-strahlige Rose
  g.strokeStyle = "rgba(212,175,55,0.85)";
  g.lineWidth = n * 0.006;
  for (const r of [0.2, 0.36, 0.38]) {
    g.beginPath();
    g.arc(m, m, n * r, 0, Math.PI * 2);
    g.stroke();
  }
  g.lineWidth = n * 0.003;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath();
    g.moveTo(m + Math.cos(a) * n * 0.2, m + Math.sin(a) * n * 0.2);
    g.lineTo(m + Math.cos(a) * n * 0.36, m + Math.sin(a) * n * 0.36);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Fackelschein in den Arkaden: unten warm, nach oben dunkel (emissiveMap, einmalig) */
let glutVerlauf: THREE.CanvasTexture | null = null;
function glutTextur(): THREE.CanvasTexture {
  if (glutVerlauf) return glutVerlauf;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, "#000000");
  v.addColorStop(0.45, "#3a1a08");
  v.addColorStop(0.8, "#c9702a");
  v.addColorStop(1, "#ffb15c");
  g.fillStyle = v;
  g.fillRect(0, 0, 4, 128);
  glutVerlauf = new THREE.CanvasTexture(c);
  glutVerlauf.colorSpace = THREE.SRGBColorSpace;
  return glutVerlauf;
}

/** Ein Rang: Säulen + Bögen als Instanzen, Gebälk-Ring, leuchtende Arkaden dahinter */
function Rang({
  radius,
  hoehe,
  y0,
  anzahl,
  s,
  stufe,
  leuchtRef,
}: {
  radius: number;
  hoehe: number;
  y0: number;
  anzahl: number;
  s: number;
  stufe: number;
  leuchtRef: React.MutableRefObject<THREE.MeshStandardMaterial[]>;
}) {
  const saeulen = useRef<THREE.InstancedMesh>(null);
  const boegen = useRef<THREE.InstancedMesh>(null);
  const spalt = (2 * Math.PI * radius) / anzahl;
  const saeuleB = spalt * 0.22;
  const bogenR = (spalt - saeuleB) / 2;
  const saeuleH = hoehe * 0.86 - bogenR;

  const geo = useMemo(
    () => ({
      saeule: new THREE.BoxGeometry(saeuleB, saeuleH, saeuleB * 1.3),
      bogen: new THREE.TorusGeometry(bogenR, saeuleB * 0.32, 6, 14, Math.PI),
      gebaelk: new THREE.CylinderGeometry(
        radius + s * 0.02,
        radius + s * 0.02,
        hoehe * 0.14,
        96,
        1,
        true,
      ),
      arkade: new THREE.CylinderGeometry(
        radius + saeuleB * 1.6,
        radius + saeuleB * 1.6,
        hoehe,
        96,
        1,
        true,
      ),
    }),
    [radius, hoehe, saeuleB, saeuleH, bogenR, s],
  );
  const mat = useMemo(() => {
    const stein = new THREE.MeshStandardMaterial({
      color: TRAVERTIN,
      roughness: 0.82,
      metalness: 0,
    });
    // obere Ränge etwas dunkler: Tiefe ohne Nebel
    stein.color.multiplyScalar(1 - stufe * 0.12);
    const gold = new THREE.MeshStandardMaterial({
      color: GOLD,
      roughness: 0.35,
      metalness: 0.9,
      side: THREE.DoubleSide,
    });
    const glut = new THREE.MeshStandardMaterial({
      color: "#120a05",
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: glutTextur(),
      emissiveIntensity: 0,
      roughness: 1,
      side: THREE.BackSide,
    });
    return { stein, gold, glut };
  }, [stufe]);

  useEffect(() => {
    leuchtRef.current[stufe] = mat.glut;
  }, [leuchtRef, mat.glut, stufe]);

  useEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < anzahl; i++) {
      const a = (i / anzahl) * Math.PI * 2;
      const ah = a + Math.PI / anzahl; // Bogen sitzt zwischen zwei Säulen
      // Säule
      o.position.set(
        Math.sin(a) * radius,
        y0 + saeuleH / 2,
        Math.cos(a) * radius,
      );
      o.rotation.set(0, a, 0);
      o.updateMatrix();
      saeulen.current?.setMatrixAt(i, o.matrix);
      // Bogen: Halbtorus, Öffnung nach unten, quer zur Blickrichtung zur Mitte
      o.position.set(
        Math.sin(ah) * radius,
        y0 + saeuleH,
        Math.cos(ah) * radius,
      );
      // Torus liegt in der XY-Ebene: um ah gedreht steht er tangential zum Rund
      o.rotation.set(0, ah, 0);
      o.updateMatrix();
      boegen.current?.setMatrixAt(i, o.matrix);
    }
    if (saeulen.current) saeulen.current.instanceMatrix.needsUpdate = true;
    if (boegen.current) boegen.current.instanceMatrix.needsUpdate = true;
  }, [anzahl, radius, y0, saeuleH]);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mat).forEach((m) => m.dispose());
    },
    [geo, mat],
  );

  return (
    <group>
      <instancedMesh
        ref={saeulen}
        args={[geo.saeule, mat.stein, anzahl]}
        receiveShadow
      />
      <instancedMesh ref={boegen} args={[geo.bogen, mat.stein, anzahl]} />
      <mesh
        geometry={geo.gebaelk}
        material={mat.gold}
        position={[0, y0 + hoehe * 0.93, 0]}
      />
      <mesh
        geometry={geo.arkade}
        material={mat.glut}
        position={[0, y0 + hoehe / 2, 0]}
      />
    </group>
  );
}

export default function Arena({
  boden,
  lowPower,
  ruhig,
}: {
  boden: { y: number; groesse: number } | null;
  lowPower: boolean;
  ruhig: boolean;
}) {
  const s = boden?.groesse ?? 1;
  const yBoden = boden?.y ?? -0.5;
  const podestH = s * 0.07;
  const yArena = yBoden - podestH;
  const R = s * 5;
  const rangH = s * 1.25;
  const raenge = lowPower ? 1 : 3;
  const invalidate = useThree((st) => st.invalidate);

  const tex = useMemo(() => bodenTextur(), []);
  const geo = useMemo(
    () => ({
      boden: new THREE.CircleGeometry(R + s * 0.4, 96),
      podest: new THREE.CylinderGeometry(s * 0.58, s * 0.64, podestH, 64),
      rand: new THREE.TorusGeometry(s * 0.6, s * 0.012, 8, 96),
      lichtring: new THREE.RingGeometry(s * 0.66, s * 0.74, 96),
      mauer: new THREE.CylinderGeometry(R, R, s * 0.18, 96, 1, true),
    }),
    [R, s, podestH],
  );
  const mat = useMemo(
    () => ({
      boden: new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 1,
        metalness: 0,
      }),
      marmor: new THREE.MeshStandardMaterial({
        color: MARMOR,
        roughness: 0.28,
        metalness: 0.05,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: GOLD,
        roughness: 0.3,
        metalness: 1,
      }),
      licht: new THREE.MeshBasicMaterial({
        color: "#ffd27a",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      mauer: new THREE.MeshStandardMaterial({
        color: "#6b5236",
        roughness: 0.95,
        side: THREE.DoubleSide,
      }),
    }),
    [tex],
  );
  useEffect(
    () => () => {
      tex.dispose();
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mat).forEach((m) => m.dispose());
    },
    [tex, geo, mat],
  );

  // Auftritt: Lichtring flammt am Podest auf, dann zünden die Arkaden Rang für Rang
  const leucht = useRef<THREE.MeshStandardMaterial[]>([]);
  const licht = useRef<THREE.MeshBasicMaterial>(mat.licht);
  useEffect(() => {
    licht.current = mat.licht;
  }, [mat.licht]);
  const t = useRef(ruhig ? 1 : 0);
  const fertig = useRef(false);
  useEffect(() => {
    invalidate();
  }, [invalidate]);
  useFrame((_, dt) => {
    if (fertig.current) return;
    t.current = Math.min(1, t.current + Math.min(dt, 0.25) / 1.8);
    const x = t.current;
    // Lichtring: kurz hell, dann sanft auf Ruhewert
    licht.current.opacity =
      x < 0.35 ? (x / 0.35) * 0.9 : 0.9 - ((x - 0.35) / 0.65) * 0.55;
    leucht.current.forEach((m, i) => {
      const start = 0.25 + i * 0.2;
      const k = Math.max(0, Math.min(1, (x - start) / 0.35));
      m.emissiveIntensity = k * (0.9 - i * 0.2);
    });
    // erst fertig, wenn alle Ränge ihr Material gemeldet und den Endwert haben
    fertig.current = x >= 1 && leucht.current.length >= raenge;
    invalidate();
  });

  return (
    <group>
      {/* Sand mit Gold-Intarsien */}
      <mesh
        geometry={geo.boden}
        material={mat.boden}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, yArena, 0]}
        receiveShadow
      />
      {/* Podest des Champions */}
      <mesh
        geometry={geo.podest}
        material={mat.marmor}
        position={[0, yBoden - podestH / 2, 0]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={geo.rand}
        material={mat.gold}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, yBoden, 0]}
      />
      <mesh
        geometry={geo.lichtring}
        material={mat.licht}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, yArena + s * 0.002, 0]}
      />
      {/* Brüstung der Arena */}
      <mesh
        geometry={geo.mauer}
        material={mat.mauer}
        position={[0, yArena + s * 0.09, 0]}
      />
      {Array.from({ length: raenge }, (_, i) => (
        <Rang
          key={i}
          stufe={i}
          radius={R + s * 0.35 + i * s * 0.32}
          hoehe={rangH}
          y0={yArena + s * 0.18 + i * rangH}
          anzahl={lowPower ? 32 : 48}
          s={s}
          leuchtRef={leucht}
        />
      ))}
      {!lowPower && (
        <>
          {/* Champion-Licht von oben auf das Podest */}
          <spotLight
            position={[0, yBoden + s * 3.2, s * 0.6]}
            angle={0.42}
            penumbra={0.8}
            intensity={1.1}
            color="#ffe2a8"
            distance={s * 8}
            decay={1.2}
          />
          <Stars
            radius={R * 3}
            depth={R * 2}
            count={700}
            factor={s * 3}
            saturation={0}
            fade
            speed={0}
          />
        </>
      )}
    </group>
  );
}
