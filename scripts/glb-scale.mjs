// Skaliert SKU-GLBs auf echte Rohlingmaße (Geometrie gebacken, Materialien unverändert).
// node scripts/glb-scale.mjs <glb> <breiteMm|-> <höheMm|-> <tiefeMm|->
//   Achsen wie scripts/glb-bounds.mjs: x = Breite, y = Höhe, z = Tiefe. "-" = Achse
//   gleichmäßig mit dem Mittel der anderen Faktoren mitskalieren (Dicke, Henkel …).
//   Zylinder (Tasse, Becher): Breite "-", Höhe = H, Tiefe = Ø → Henkel wächst proportional mit.
// Maße aus der Einkaufsliste 29.11.2026 (Lieferantenkatalog/-seite), nie geschätzt.
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { transformMesh } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";

const [file, ...soll] = process.argv.slice(2);
if (!file || soll.length !== 3) {
  console.error("Aufruf: node scripts/glb-scale.mjs <glb> <breiteMm|-> <höheMm|-> <tiefeMm|->");
  process.exit(1);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "draco3d.decoder": await draco3d.createDecoderModule(),
  "draco3d.encoder": await draco3d.createEncoderModule(),
});
const doc = await io.read(file);
const scene = doc.getRoot().listScenes()[0];
const b = getBounds(scene);
const ist = b.max.map((v, i) => (v - b.min[i]) * 1000);
const f = soll.map((s, i) => (s === "-" ? null : Number(s) / ist[i]));
const bekannt = f.filter((v) => v !== null);
if (bekannt.length === 0) throw new Error("mindestens eine Achse angeben");
const mittel = bekannt.reduce((a, v) => a + v, 0) / bekannt.length;
const k = f.map((v) => v ?? mittel);
const M = [k[0], 0, 0, 0, 0, k[1], 0, 0, 0, 0, k[2], 0, 0, 0, 0, 1];
const done = new Set();
for (const node of doc.getRoot().listNodes()) {
  let mesh = node.getMesh();
  if (!mesh) continue;
  // Mehrfach genutztes Mesh (Instanzen): eigene Kopie je Knoten, sonst fallen alle
  // Instanzen nach dem Zurücksetzen der Knoten auf die erste Position zusammen.
  if (done.has(mesh)) {
    const copy = doc.createMesh(mesh.getName());
    for (const prim of mesh.listPrimitives()) copy.addPrimitive(prim.clone());
    mesh = copy;
    node.setMesh(mesh);
  }
  transformMesh(mesh, node.getWorldMatrix());
  transformMesh(mesh, M);
  done.add(mesh);
}
for (const node of doc.getRoot().listNodes()) {
  node.setTranslation([0, 0, 0]);
  node.setRotation([0, 0, 0, 1]);
  node.setScale([1, 1, 1]);
}
await io.write(file, doc);
const n = getBounds(doc.getRoot().listScenes()[0]);
const neu = n.max.map((v, i) => ((v - n.min[i]) * 1000).toFixed(0));
console.log(
  file.split("/").pop(),
  "vorher",
  ist.map((v) => v.toFixed(0)).join("×"),
  "→ nachher",
  neu.join("×"),
  "mm",
);
