// Prüft für jedes SKU-Modell, ob das Druckmotiv (Vorschau-Druckfläche) sichtbare, zur Kamera
// zeigende Flächen VORN am Produkt trifft. Gleiche Regeln wie app/components/Shirt3D.tsx
// (Bezugsfläche) und lib/druck-decal.ts (Projektion).
// Aufruf: node --experimental-strip-types scripts/druck-abdeckung.mts [SKU …]
// Draco-Modelle lassen sich in Node nicht laden und werden aufgelistet.
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { baueDruckGeometrie, szenenBox } from "../lib/druck-decal.ts";

const g = globalThis as Record<string, unknown>;
g.self = globalThis;
g.window = globalThis;
g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

const R = { top: 22, left: 25, width: 50, height: 56 }; // PREVIEW_RECT in lib/print-spec.ts
const alle = fs
  .readdirSync("public/models/sku")
  .map((f) => f.match(/^(\d{3})-v1\.glb$/)?.[1])
  .filter((x): x is string => !!x)
  .sort();
const skus = process.argv.length > 2 ? process.argv.slice(2) : alle;
const loader = new GLTFLoader();
let gut = 0;
const schlecht: string[] = [];
const draco: string[] = [];
for (const sku of skus) {
  const b = fs.readFileSync(`public/models/sku/${sku}-v1.glb`);
  let gltf: { scene: THREE.Object3D };
  try {
    gltf = await new Promise((res, rej) =>
      loader.parse(
        b.buffer.slice(
          b.byteOffset,
          b.byteOffset + b.byteLength,
        ) as ArrayBuffer,
        "",
        res as never,
        rej,
      ),
    );
  } catch {
    draco.push(sku);
    continue;
  }
  const wurzel = gltf.scene;
  wurzel.updateMatrixWorld(true);
  // Bezugsfläche wie Shirt3D: meiste Ecken, außer Vorderansicht < 25 % der größten
  let haupt: THREE.Mesh | null = null;
  let bc = 0;
  const fl = new Map<THREE.Mesh, number>();
  wurzel.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const sb = szenenBox(wurzel, m);
    fl.set(m, (sb.max.x - sb.min.x) * (sb.max.y - sb.min.y));
    const c = m.geometry.attributes.position.count;
    if (c > bc) {
      bc = c;
      haupt = m;
    }
  });
  let gr: THREE.Mesh | null = null;
  let gf = 0;
  fl.forEach((f, m) => {
    if (f > gf) {
      gf = f;
      gr = m;
    }
  });
  if (gr && (fl.get(haupt!) ?? 0) < 0.25 * gf) haupt = gr;
  const hb = szenenBox(wurzel, haupt!);
  const c = new THREE.Vector3();
  const s = new THREE.Vector3();
  hb.getCenter(c);
  hb.getSize(s);
  const ganz = new THREE.Box3().setFromObject(wurzel);
  const gc = new THREE.Vector3();
  const gs = new THREE.Vector3();
  ganz.getCenter(gc);
  ganz.getSize(gs);
  const w = (s.x * R.width) / 100;
  const h = (s.y * R.height) / 100;
  const x = c.x + s.x * ((R.left + R.width / 2 - 50) / 100);
  const y = c.y + s.y * (0.5 - (R.top + R.height / 2) / 100);
  const geo = baueDruckGeometrie(wurzel, {
    mitte: [x, y, gc.z],
    groesse: [w, h, gs.z * 1.2 + 1e-3],
    vorne: true,
  });
  let flaeche = 0;
  let zs = 0;
  let n = 0;
  if (geo) {
    const p = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < p.length; i += 9) {
      flaeche +=
        Math.abs(
          (p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) -
            (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1]),
        ) / 2;
      zs += (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
      n++;
    }
  }
  const anteil = flaeche / (w * h);
  // Lage: 0 = Rückseite, 1 = Vorderkante des Produkts
  const lage = n ? (zs / n - ganz.min.z) / Math.max(gs.z, 1e-6) : 0;
  if (anteil > 0.5) gut++;
  else
    schlecht.push(
      `${sku}(Deckung ${(anteil * 100).toFixed(0)} %, Lage ${lage.toFixed(2)})`,
    );
}
console.log(
  "Vorn und > 50 % gedeckt:",
  gut,
  "von",
  skus.length - draco.length,
  "| auffällig:",
  schlecht.join(" ") || "keine",
);
console.log("Draco (in Node nicht ladbar):", draco.length, draco.join(" "));
