// Puppe verkleinern OHNE Reihenfolge der Dreiecke zu ändern (die Bitmaske hängt daran):
// nur Quantisierung, kein Draco/weld/reorder.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { quantize } from "@gltf-transform/functions";
import fs from "fs";
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(src);
await d.transform(quantize({ quantizePosition: 14, quantizeNormal: 10 }));
await io.write(out, d);
console.log(out.split("/").pop(), (fs.statSync(out).size / 1024).toFixed(0), "KB");
