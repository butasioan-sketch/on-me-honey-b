"use client";

// 3D-Teil der Produkt-Galaxie: Logo als Sonne, Kategorien als goldene Umlaufbahnen,
// Produkte als Medaillons auf Podesten. Rendert nur bei Bedarf (frameloop "demand").
import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Billboard, Line, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { GalaxieRing } from "@/lib/catalog/galaxie";

/** Ellipsen-Stauchung (Blick schräg von oben) */
const E = 0.42;

export interface SzeneProps {
  ringe: GalaxieRing[];
  /** Index des hervorgehobenen Rings */
  aktiv: number;
  /** Drehwinkel je Ring (Bogenmaß) */
  drehung: number[];
  /** Nur ein Ring (Kategorieseite) */
  einzeln: boolean;
  /** Produkte je Ring in der Übersicht (Kategorieseite: alle) */
  maxProRing: number;
  onWaehle: (ring: number, produkt: number) => void;
}

/** Bahnradius je Ring */
export function radius(i: number, einzeln: boolean): number {
  return einzeln ? 5.4 : 2.3 + i * 0.62;
}

function Sonne({ gross }: { gross: boolean }) {
  const logo = useTexture("/logo-galaxie.webp");
  const glow = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, "rgba(255,214,120,1)");
    r.addColorStop(0.35, "rgba(255,170,40,0.85)");
    r.addColorStop(0.7, "rgba(255,120,0,0.25)");
    r.addColorStop(1, "rgba(255,100,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);
  const s = gross ? 0.72 : 0.6;
  return (
    <Billboard position={[0, gross ? 1.7 : 2.6, 0]}>
      <mesh scale={[5.2 * s, 5.2 * s, 1]}>
        <planeGeometry />
        <meshBasicMaterial
          map={glow}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh position={[0, 0, 0.01]} scale={[2.7 * s, 2.7 * s, 1]}>
        <planeGeometry />
        <meshBasicMaterial
          map={logo}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </Billboard>
  );
}

function Bahn({ r, hell }: { r: number; hell: boolean }) {
  const punkte = useMemo(() => {
    const p: [number, number, number][] = [];
    for (let k = 0; k <= 128; k++) {
      const a = (k / 128) * Math.PI * 2;
      p.push([Math.cos(a) * r, 0, Math.sin(a) * r * E]);
    }
    return p;
  }, [r]);
  return (
    <Line
      points={punkte}
      color={hell ? "#ffd27a" : "#b8862e"}
      lineWidth={hell ? 2.4 : 1.2}
      transparent
      opacity={hell ? 0.95 : 0.45}
    />
  );
}

function Medaillon({
  url,
  pos,
  groesse,
  hell,
  onClick,
}: {
  url: string;
  pos: [number, number, number];
  groesse: number;
  hell: boolean;
  onClick: () => void;
}) {
  const tex = useTexture(url);
  return (
    <group position={pos}>
      {/* goldenes Podest */}
      <mesh
        position={[0, -0.04, 0]}
        scale={[groesse * 0.62, 1, groesse * 0.62 * E * 1.6]}
      >
        <cylinderGeometry args={[1, 1, 0.06, 40]} />
        <meshBasicMaterial
          color={hell ? "#e9b949" : "#8a6420"}
          transparent
          opacity={hell ? 0.9 : 0.6}
        />
      </mesh>
      <Billboard position={[0, groesse * 0.55, 0]}>
        <mesh
          scale={[groesse, groesse, 1]}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
        >
          <planeGeometry />
          <meshBasicMaterial
            map={tex}
            transparent
            opacity={hell ? 1 : 0.55}
            toneMapped={false}
          />
        </mesh>
      </Billboard>
    </group>
  );
}

/** Löst bei jeder Zustandsänderung ein neues Bild aus (frameloop "demand"). */
function Neuzeichnen({ dep }: { dep: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [dep, invalidate]);
  return null;
}

function Ringe({
  ringe,
  aktiv,
  drehung,
  einzeln,
  maxProRing,
  onWaehle,
}: SzeneProps) {
  return (
    <>
      {ringe.map((ring, i) => {
        if (einzeln && i !== aktiv) return null;
        const r = radius(einzeln ? 0 : i, einzeln);
        const hell = einzeln || i === aktiv;
        const liste = ring.produkte.slice(0, maxProRing);
        const n = liste.length;
        return (
          <group key={ring.id}>
            <Bahn r={r} hell={hell} />
            {liste.map((p, k) => {
              const a = (k / n) * Math.PI * 2 + (drehung[i] ?? 0);
              const x = Math.cos(a) * r;
              const z = Math.sin(a) * r * E;
              // vorne (z groß) größer, hinten kleiner
              const vorne = (z / (r * E) + 1) / 2;
              const dichte = Math.min(1, 16 / n);
              const g = einzeln
                ? (0.6 + vorne * 0.65) * dichte
                : hell
                  ? 0.5 + vorne * 0.35
                  : 0.3 + vorne * 0.16;
              return (
                <Medaillon
                  key={p.sku}
                  url={p.medaillon}
                  pos={[x, 0, z]}
                  groesse={g}
                  hell={hell}
                  onClick={() => onWaehle(i, k)}
                />
              );
            })}
          </group>
        );
      })}
    </>
  );
}

export default function GalaxieSzene(props: SzeneProps) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      style={{ position: "absolute", inset: 0 }}
      aria-hidden="true"
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [0, 5.6, props.einzeln ? 10 : 11.5], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) =>
          // tiefer anvisieren → Ringe weiter oben, die Karte verdeckt die vorderen Produkte nicht
          camera.lookAt(0, props.einzeln ? -1.4 : -0.9, 0)
        }
        style={{ background: "transparent" }}
      >
        <Stars
          radius={60}
          depth={35}
          count={1800}
          factor={3}
          saturation={0}
          fade
          speed={0}
        />
        <Suspense fallback={null}>
          <Sonne gross={!props.einzeln} />
          <Ringe {...props} />
        </Suspense>
        <Neuzeichnen dep={[props.aktiv, props.drehung]} />
      </Canvas>
    </div>
  );
}
