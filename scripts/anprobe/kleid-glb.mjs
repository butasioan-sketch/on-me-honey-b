// Angepasstes Kleidungsstück: Original-GLB (Textur, UV, Normalen) + neue Positionen (Weltkoordinaten) → Draco-GLB
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { draco } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import fs from "fs";
const [src, npy, out, bodenNpy] = process.argv.slice(2);
// optional: Maske entfernter Bodenflächen (numpy bool, je Dreieck ein Byte)
const boden = bodenNpy && fs.existsSync(bodenNpy) ? (() => { const b = fs.readFileSync(bodenNpy); const h = b.readUInt16LE(8); return b.subarray(10 + h); })() : null;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "draco3d.decoder": await draco3d.createDecoderModule(), "draco3d.encoder": await draco3d.createEncoderModule() });
const buf = fs.readFileSync(npy); const hl = buf.readUInt16LE(8); const P = new Float32Array(buf.buffer.slice(buf.byteOffset + 10 + hl, buf.byteOffset + buf.length));
const d = await io.read(src); let o = 0;
for (const node of d.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue;
  node.setMatrix([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  for (const prim of mesh.listPrimitives()) { const pos = prim.getAttribute("POSITION"); const n = pos.getCount();
    pos.setArray(P.slice(o * 3, (o + n) * 3)); o += n;
    if (boden) { const idx = prim.getIndices(); const alt = idx.getArray(); const neu = [];
      for (let f = 0; f < alt.length / 3; f++) if (!boden[f]) neu.push(alt[3*f], alt[3*f+1], alt[3*f+2]);
      idx.setArray(new Uint32Array(neu)); console.log("Bodenflächen entfernt:", alt.length / 3 - neu.length / 3); } } }
if (o * 3 !== P.length) throw new Error(`Eckenzahl passt nicht: ${o * 3} vs ${P.length}`);
await d.transform(draco({ method: "edgebreaker" })); await io.write(out, d);
console.log(out.split("/").pop(), (fs.statSync(out).size / 1024).toFixed(0), "KB");
