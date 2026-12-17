// GLB → JSON (Positionen in Weltkoordinaten + Dreiecke) für die Passungsprüfung
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import draco3d from "draco3dgltf";
import fs from "fs";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "draco3d.decoder": await draco3d.createDecoderModule() });
const [src, out] = process.argv.slice(2);
const d = await io.read(src); const P = []; const T = [];
for (const node of d.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION"); const idx = prim.getIndices(); const base = P.length / 3;
    for (let i = 0; i < pos.getCount(); i++) { const [x, y, z] = pos.getElement(i, []);
      P.push(M[0]*x+M[4]*y+M[8]*z+M[12], M[1]*x+M[5]*y+M[9]*z+M[13], M[2]*x+M[6]*y+M[10]*z+M[14]); }
    const n = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < n; i++) T.push(base + (idx ? idx.getScalar(i) : i));
  }
}
fs.writeFileSync(out, JSON.stringify({ P, T })); console.log(src.split("/").pop(), "Ecken", P.length / 3, "Dreiecke", T.length / 3);
