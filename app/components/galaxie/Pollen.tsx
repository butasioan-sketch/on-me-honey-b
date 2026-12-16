"use client";

/**
 * Pollenflug (Jonny 16.12.2026: „mehr Leben, weitere Animations-Upgrades“).
 * Honig braucht Blüten: In Ruhe schweben wenige leuchtende Pollen um das Produkt. Bei jedem
 * Produkt- oder Kategoriewechsel steigt ein Schwarm in der Blütenfarbe der Kategorie spiralförmig
 * vom Produkt auf und verglimmt. Ein Punkte-Objekt, ein Draw-Call; Verblassen über die
 * Vertex-Farbe (additiv), deshalb ohne eigenen Shader.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const RUHE = 14;
const SCHWARM = 46;
const N = RUHE + SCHWARM;

function punktTextur(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, "rgba(255,255,255,1)");
  v.addColorStop(0.25, "rgba(255,255,255,0.75)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Additiv nur in den Farbkanälen: die Leinwand ist durchsichtig über dem CSS-Hintergrund;
 *  normales Additive addiert auch Deckkraft, dann verdunkelt ein schwarzer (verglühter)
 *  Pollen den Hintergrund als dunkler Fleck. So bleibt Alpha unverändert, es kommt nur Licht dazu. */
export function nurLicht(m: THREE.Material): void {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
}

function erzeugeDaten() {
  const pos = new Float32Array(N * 3);
  const farbe = new Float32Array(N * 3);
  // je Teilchen: Winkel, Radius, Steiggeschwindigkeit, Alter, Lebensdauer, Drall
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(farbe, 3));
  return {
    pos,
    farbe,
    winkel: new Float32Array(N),
    radius: new Float32Array(N),
    steig: new Float32Array(N),
    alter: new Float32Array(N).fill(99),
    leben: new Float32Array(N).fill(1),
    drall: new Float32Array(N),
    geo,
  };
}

export function Pollen({
  ausloeser,
  akzent,
  bewegt,
  boden,
  hoehe,
}: {
  /** wechselt bei jedem Produkt-/Kategoriewechsel (z. B. die SKU) */
  ausloeser: string | null;
  akzent: string;
  /** false bei „Bewegung anhalten“, reduzierter Bewegung oder Sparmodus */
  bewegt: boolean;
  boden: number;
  hoehe: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  type Daten = ReturnType<typeof erzeugeDaten>;
  const datenRef = useRef<Daten | null>(null);
  const punkte = useRef<THREE.Points>(null);
  useEffect(() => {
    const d = erzeugeDaten();
    datenRef.current = d;
    const tex = punktTextur();
    const mat = new THREE.PointsMaterial({
      size: 0.085,
      map: tex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    nurLicht(mat);
    if (punkte.current) {
      punkte.current.geometry = d.geo;
      punkte.current.material = mat;
    }
    return () => {
      datenRef.current = null;
      d.geo.dispose();
      tex.dispose();
      mat.dispose();
    };
  }, []);
  const ziel = useMemo(() => new THREE.Color(akzent), [akzent]);
  const gold = useMemo(() => new THREE.Color("#ffe6a6"), []);

  const neu = (d: Daten, i: number, schwarm: boolean) => {
    d.winkel[i] = Math.random() * Math.PI * 2;
    d.radius[i] = schwarm
      ? 0.35 + Math.random() * 0.55
      : 0.7 + Math.random() * 0.9;
    d.steig[i] = schwarm
      ? 0.55 + Math.random() * 0.7
      : 0.08 + Math.random() * 0.12;
    d.leben[i] = schwarm ? 1.4 + Math.random() * 1.2 : 4 + Math.random() * 4;
    d.drall[i] = (schwarm ? 1.4 : 0.25) * (Math.random() < 0.5 ? -1 : 1);
    d.alter[i] = schwarm ? Math.random() * -0.25 : Math.random() * d.leben[i];
    d.pos[i * 3 + 1] =
      boden + (schwarm ? Math.random() * 0.2 : Math.random() * hoehe);
  };

  // Ruhe-Pollen anlegen
  const bereit = useRef(false);
  // Schwarm beim Wechsel auslösen (nicht beim ersten Anzeigen)
  const vorher = useRef<string | null>(null);
  useEffect(() => {
    const d = datenRef.current;
    if (!d) return;
    if (!bereit.current) {
      for (let i = 0; i < RUHE; i++) neu(d, i, false);
      bereit.current = true;
    }
    if (vorher.current !== null && ausloeser !== vorher.current && bewegt) {
      for (let i = RUHE; i < N; i++) neu(d, i, true);
      invalidate();
    }
    vorher.current = ausloeser;
    // neu() liest nur Refs und Props von boden/hoehe
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ausloeser]);

  const zeit = useRef(0);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    zeit.current += d;
    const z = datenRef.current;
    if (!z) return;
    let lebendig = false;
    for (let i = 0; i < N; i++) {
      const schwarm = i >= RUHE;
      z.alter[i] += d;
      const a = z.alter[i];
      if (a >= z.leben[i]) {
        if (!schwarm && bewegt) neu(z, i, false);
        else {
          z.farbe[i * 3] = z.farbe[i * 3 + 1] = z.farbe[i * 3 + 2] = 0;
          continue;
        }
      }
      if (a < 0) {
        z.farbe[i * 3] = z.farbe[i * 3 + 1] = z.farbe[i * 3 + 2] = 0;
        lebendig = true;
        continue;
      }
      const t = a / z.leben[i];
      z.winkel[i] += z.drall[i] * d * (schwarm ? 1.2 - t * 0.6 : 1);
      const r = z.radius[i] * (schwarm ? 1 + t * 0.6 : 1);
      z.pos[i * 3] = Math.cos(z.winkel[i]) * r;
      z.pos[i * 3 + 2] = Math.sin(z.winkel[i]) * r;
      z.pos[i * 3 + 1] +=
        z.steig[i] * d * (schwarm ? 1 - t * 0.5 : 1) +
        (schwarm ? 0 : Math.sin(zeit.current * 1.3 + i) * 0.0015);
      // Ein- und Ausblenden, beim Schwarm erst golden, dann in der Blütenfarbe
      const hell =
        Math.min(1, t * (schwarm ? 8 : 3)) * Math.pow(1 - t, schwarm ? 1.4 : 1);
      const k = schwarm ? Math.min(1, t * 2.2) : 0.8;
      const rr = gold.r + (ziel.r - gold.r) * k;
      const gg = gold.g + (ziel.g - gold.g) * k;
      const bb = gold.b + (ziel.b - gold.b) * k;
      const s = hell * (schwarm ? 1.25 : 0.7);
      z.farbe[i * 3] = rr * s;
      z.farbe[i * 3 + 1] = gg * s;
      z.farbe[i * 3 + 2] = bb * s;
      if (schwarm) lebendig = true;
    }
    z.geo.attributes.position.needsUpdate = true;
    z.geo.attributes.color.needsUpdate = true;
    // Szene steht still (frameloop „demand“): nur so lange nachzeichnen, wie der Schwarm lebt
    if (lebendig) invalidate();
  });

  return <points ref={punkte} frustumCulled={false} />;
}
