// Druck-Decal im Raum des ganzen Produkts (Jonny 13.12.2026).
//
// Vorher: Decal nur auf dem Mesh mit den meisten Ecken, projiziert entlang dessen lokaler z-Achse
// und nur 55 % der Dicke tief. Ergebnis im Test über alle Produkte: bei 55 von 121 SKUs kein
// sichtbares Motiv (Untersetzer: Oberfläche ist ein anderes Mesh; Hundemarke: Knoten um 90°
// gedreht, z trifft nur die Kante; Teller: vertiefte Mitte liegt hinter der Projektionsbox).
//
// Jetzt: Projektion aus Kamerasicht (Szenen-z) über die volle Tiefe, auf alle Meshes, die die
// Projektionsbox schneiden; übrig bleiben nur Dreiecke, die zur Kamera zeigen (sonst schlägt
// das Motiv auf die Rückseite durch). Ergebnis liegt im Raum der Szenenwurzel.
import * as THREE from "three";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";

export interface DruckBox {
  /** Mitte der Projektionsbox im Szenenraum */
  mitte: [number, number, number];
  /** Breite, Höhe, Tiefe der Projektionsbox */
  groesse: [number, number, number];
  /** Vorderseite (Blick entlang −z) oder Rückseite (+z) */
  vorne: boolean;
}

/** Matrix eines Objekts relativ zur Szenenwurzel (unabhängig von Drehung/Bounds darüber) */
function relativ(wurzel: THREE.Object3D, o: THREE.Object3D): THREE.Matrix4 {
  const inv = wurzel.matrixWorld.clone().invert();
  return new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
}

/** Achsparallele Box eines Meshes im Szenenraum */
export function szenenBox(
  wurzel: THREE.Object3D,
  mesh: THREE.Mesh,
): THREE.Box3 {
  wurzel.updateMatrixWorld(true);
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(relativ(wurzel, mesh));
}

/**
 * Baut die Druckgeometrie. Gibt null zurück, wenn kein zur Kamera zeigendes Dreieck getroffen wird.
 * minZuKamera: Mindest-Ausrichtung zur Kamera (Kosinus), 0.15 ≈ bis 81° schräg.
 */
export function baueDruckGeometrie(
  wurzel: THREE.Object3D,
  box: DruckBox,
  minZuKamera = 0.15,
): THREE.BufferGeometry | null {
  wurzel.updateMatrixWorld(true);
  const [w, h, t] = box.groesse;
  const mitte = new THREE.Vector3(...box.mitte);
  const drehung = new THREE.Euler(0, box.vorne ? 0 : Math.PI, 0);
  const groesse = new THREE.Vector3(w, h, t);
  const projBox = new THREE.Box3().setFromCenterAndSize(
    mitte,
    new THREE.Vector3(w, h, t),
  );
  const richtung = box.vorne ? 1 : -1;
  // 1. Alle Kandidaten-Dreiecke sammeln (alle Meshes, beide Normalenrichtungen), Tiefe so
  //    gedreht, dass größer = näher an der Kamera.
  type Dreieck = { p: number[]; n: number[] | null; uv: number[]; nz: number };
  const kandidaten: Dreieck[] = [];
  // Große Dreiecke vierteln, bis sie höchstens 1/16 der Druckfläche überspannen: sonst entscheidet
  // ein einziger Mittelpunkt über ein ganzes Flächenstück (Geldbeutel 041: Lasche verdeckte
  // die Mitte großer Dreiecke, die halbe Vorderseite fiel weg).
  const maxSpann = Math.max(w, h) / 16;
  const mitteVon = (a: number[], x: number, y: number, dim: number) =>
    Array.from(
      { length: dim },
      (_, k) => (a[x * dim + k] + a[y * dim + k]) / 2,
    );
  const teile = (d: Dreieck, tiefeRek: number) => {
    const xs = [d.p[0], d.p[3], d.p[6]];
    const ys = [d.p[1], d.p[4], d.p[7]];
    const spann = Math.max(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
    if (spann <= maxSpann || tiefeRek >= 6) {
      kandidaten.push(d);
      return;
    }
    // Ecken 0,1,2 und Kantenmitten 3 (0–1), 4 (1–2), 5 (2–0)
    const P = [
      ...d.p,
      ...mitteVon(d.p, 0, 1, 3),
      ...mitteVon(d.p, 1, 2, 3),
      ...mitteVon(d.p, 2, 0, 3),
    ];
    const U = [
      ...d.uv,
      ...mitteVon(d.uv, 0, 1, 2),
      ...mitteVon(d.uv, 1, 2, 2),
      ...mitteVon(d.uv, 2, 0, 2),
    ];
    const Nn = d.n
      ? [
          ...d.n,
          ...mitteVon(d.n, 0, 1, 3),
          ...mitteVon(d.n, 1, 2, 3),
          ...mitteVon(d.n, 2, 0, 3),
        ]
      : null;
    for (const [a, b, c] of [
      [0, 3, 5],
      [3, 1, 4],
      [5, 4, 2],
      [3, 4, 5],
    ]) {
      const nimm = (arr: number[], dim: number) =>
        [a, b, c].flatMap((v) => arr.slice(v * dim, v * dim + dim));
      teile(
        { p: nimm(P, 3), n: Nn ? nimm(Nn, 3) : null, uv: nimm(U, 2), nz: d.nz },
        tiefeRek + 1,
      );
    }
  };
  wurzel.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes.position) return;
    if (m.userData.druck) return; // eigene Decals nicht erneut bedrucken
    if (!szenenBox(wurzel, m).intersectsBox(projBox)) return;
    // DecalGeometry liest nur geometry und matrixWorld: Stellvertreter im Szenenraum
    const stell = {
      geometry: m.geometry,
      matrixWorld: relativ(wurzel, m),
    } as unknown as THREE.Mesh;
    let d: THREE.BufferGeometry;
    try {
      d = new DecalGeometry(stell, mitte, drehung, groesse);
    } catch {
      return;
    }
    const p = d.attributes.position.array as ArrayLike<number>;
    const n = d.attributes.normal?.array as ArrayLike<number> | undefined;
    const u = d.attributes.uv.array as ArrayLike<number>;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i + 8 < p.length; i += 9) {
      // Ausrichtung aus der Geometrie (nicht aus den Normalen: viele Modelle haben nach innen
      // zeigende Normalen – Topflappen 063, Bandana 027, Läufer 059 trafen so die Rückseite)
      a.set(p[i], p[i + 1], p[i + 2]);
      b.set(p[i + 3], p[i + 4], p[i + 5]);
      c.set(p[i + 6], p[i + 7], p[i + 8]);
      const nz = Math.abs(b.sub(a).cross(c.sub(a)).normalize().z);
      if (!(nz >= minZuKamera)) continue; // hochkant zur Kamera: nicht bedrucken
      const j = (i / 3) * 2;
      teile(
        {
          p: Array.from({ length: 9 }, (_, k) => p[i + k]),
          n: n ? Array.from({ length: 9 }, (_, k) => n[i + k]) : null,
          uv: Array.from({ length: 6 }, (_, k) => u[j + k]),
          nz,
        },
        0,
      );
    }
    d.dispose();
  });
  if (kandidaten.length === 0) return null;

  // 2. Tiefenkarte über die Druckfläche: je Zelle die vorderste Fläche. Gedruckt wird nur, was
  //    an seiner Stelle vorn liegt – mehrschichtige Produkte (Untersetzer, Schilder, Teller mit
  //    Unterseite) bekommen das Motiv so nur oben und nicht zusätzlich auf der hinteren Schicht.
  const N = 64;
  const x0 = mitte.x - w / 2;
  const y0 = mitte.y - h / 2;
  const karte = new Float32Array(N * N).fill(-Infinity);
  const tiefe = (z: number) => z * richtung;
  const zelle = (x: number, y: number) => {
    const cx = Math.min(N - 1, Math.max(0, Math.floor(((x - x0) / w) * N)));
    const cy = Math.min(N - 1, Math.max(0, Math.floor(((y - y0) / h) * N)));
    return cy * N + cx;
  };
  for (const d of kandidaten) {
    const [ax, ay, az, bx, by, bz, qx, qy, qz] = d.p;
    const det = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy);
    if (Math.abs(det) < 1e-14) continue;
    const minX = Math.max(0, Math.floor(((Math.min(ax, bx, qx) - x0) / w) * N));
    const maxX = Math.min(
      N - 1,
      Math.floor(((Math.max(ax, bx, qx) - x0) / w) * N),
    );
    const minY = Math.max(0, Math.floor(((Math.min(ay, by, qy) - y0) / h) * N));
    const maxY = Math.min(
      N - 1,
      Math.floor(((Math.max(ay, by, qy) - y0) / h) * N),
    );
    for (let cy = minY; cy <= maxY; cy++)
      for (let cx = minX; cx <= maxX; cx++) {
        const px = x0 + ((cx + 0.5) / N) * w;
        const py = y0 + ((cy + 0.5) / N) * h;
        const l1 = ((by - qy) * (px - qx) + (qx - bx) * (py - qy)) / det;
        const l2 = ((qy - ay) * (px - qx) + (ax - qx) * (py - qy)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = tiefe(l1 * az + l2 * bz + l3 * qz);
        const k = cy * N + cx;
        if (z > karte[k]) karte[k] = z;
      }
  }
  // Toleranz: gekrümmte Flächen innerhalb einer Zelle, aber kleiner als typische Schichtabstände
  const tol = Math.max(t * 0.04, 2e-4);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (const d of kandidaten) {
    const zx = (d.p[0] + d.p[3] + d.p[6]) / 3;
    const zy = (d.p[1] + d.p[4] + d.p[7]) / 3;
    // vorderster Eckpunkt: schräge Dreiecke an Wölbungen zählen, solange sie nach vorn reichen
    const zz = Math.max(tiefe(d.p[2]), tiefe(d.p[5]), tiefe(d.p[8]));
    const vorn = karte[zelle(zx, zy)];
    if (Number.isFinite(vorn) && zz < vorn - tol) continue; // verdeckt
    for (let k = 0; k < 9; k++) pos.push(d.p[k]);
    if (d.n) {
      // Normalen zur Kamera drehen, damit das Licht wie auf der Vorderseite fällt
      const nzMittel = (d.n[2] + d.n[5] + d.n[8]) / 3;
      const dreh = nzMittel * richtung < 0;
      for (let k = 0; k < 9; k++) nor.push(dreh ? -d.n[k] : d.n[k]);
    }
    for (let k = 0; k < 6; k++) uv.push(d.uv[k]);
  }
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (nor.length === pos.length)
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  else g.computeVertexNormals();
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
