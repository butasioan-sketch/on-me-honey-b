// Prüft für jedes SKU-Modell, ob das Druckmotiv (Vorschau-Druckfläche) sichtbare, zur Kamera
// zeigende Flächen trifft. Aufruf: node --experimental-strip-types scripts/druck-abdeckung.mts
// (Draco-Modelle lassen sich in Node nicht laden und werden aufgelistet.)
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { baueDruckGeometrie, szenenBox } from "../lib/druck-decal.ts";
(globalThis as any).self = globalThis;
(globalThis as any).window = globalThis;
(globalThis as any).createImageBitmap = async () => ({
  width: 1,
  height: 1,
  close() {},
});
const R = { top: 22, left: 25, width: 50, height: 56 };
const loader = new GLTFLoader();
const skus = fs
  .readdirSync("public/models/sku")
  .map((f) => f.match(/^(\d{3})-v1\.glb$/)?.[1])
  .filter((x): x is string => !!x)
  .sort();
let gut = 0,
  schlecht: string[] = [],
  draco: string[] = [];
for (const sku of skus) {
  const b = fs.readFileSync(`public/models/sku/${sku}-v1.glb`);
  let gltf: any;
  try {
    gltf = await new Promise((res, rej) =>
      loader.parse(
        b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
        "",
        res,
        rej,
      ),
    );
  } catch {
    draco.push(sku);
    continue;
  }
  const wurzel = gltf.scene as THREE.Object3D;
  wurzel.updateMatrixWorld(true);
  let haupt: THREE.Mesh | null = null,
    bc = 0;
  wurzel.traverse((o: any) => {
    if (o.isMesh) {
      const c = o.geometry.attributes.position.count;
      if (c > bc) {
        bc = c;
        haupt = o;
      }
    }
  });
  const hb = szenenBox(wurzel, haupt!);
  const c = new THREE.Vector3(),
    s = new THREE.Vector3();
  hb.getCenter(c);
  hb.getSize(s);
  const ganz = new THREE.Box3().setFromObject(wurzel);
  const gc = new THREE.Vector3(),
    gs = new THREE.Vector3();
  ganz.getCenter(gc);
  ganz.getSize(gs);
  const w = (s.x * R.width) / 100,
    h = (s.y * R.height) / 100;
  const x = c.x + s.x * ((R.left + R.width / 2 - 50) / 100),
    y = c.y + s.y * (0.5 - (R.top + R.height / 2) / 100);
  const geo = baueDruckGeometrie(wurzel, {
    mitte: [x, y, gc.z],
    groesse: [w, h, gs.z * 1.2 + 1e-3],
    vorne: true,
  });
  const n = geo ? geo.attributes.position.count / 3 : 0;
  // sichtbare Fläche: Summe der Dreiecksflächen projiziert auf xy, relativ zur Druckbox
  let flaeche = 0;
  if (geo) {
    const p = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < p.length; i += 9)
      flaeche +=
        Math.abs(
          (p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) -
            (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1]),
        ) / 2;
  }
  const anteil = flaeche / (w * h);
  if (anteil > 0.5) gut++;
  else schlecht.push(`${sku}(${n} Dr., ${(anteil * 100).toFixed(0)} %)`);
}
console.log(
  "Deckung > 50 % der Druckfläche:",
  gut,
  "von",
  skus.length - draco.length,
  "| unter 50 %:",
  schlecht.join(" ") || "keine",
);
console.log("Draco (in Node nicht ladbar):", draco.length, draco.join(" "));
