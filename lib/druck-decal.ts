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
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const richtung = box.vorne ? 1 : -1;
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
    // Einseitige dünne Flächen (Fahne, Wimpel): Normalen zeigen oft nach hinten. Trifft die
    // Kamera-Seite nichts, gilt bei dünnen Meshes die Gegenrichtung.
    const mb = szenenBox(wurzel, m);
    const ms = new THREE.Vector3();
    mb.getSize(ms);
    const duenn = ms.z < 0.15 * Math.max(ms.x, ms.y);
    const vorher = pos.length;
    const nimm = (seite: number) => {
      for (let i = 0; i + 8 < p.length; i += 9) {
        // Ausrichtung zur Kamera aus den Eckennormalen (robust gegen gemischte Windungsrichtung)
        let nz = 0;
        if (n) nz = (n[i + 2] + n[i + 5] + n[i + 8]) / 3;
        else {
          const a = new THREE.Vector3(p[i], p[i + 1], p[i + 2]);
          const b = new THREE.Vector3(p[i + 3], p[i + 4], p[i + 5]);
          const c = new THREE.Vector3(p[i + 6], p[i + 7], p[i + 8]);
          nz = b.sub(a).cross(c.sub(a)).normalize().z;
        }
        if (nz * seite < minZuKamera) continue;
        for (let k = 0; k < 9; k++) pos.push(p[i + k]);
        if (n) for (let k = 0; k < 9; k++) nor.push(n[i + k]);
        const j = (i / 3) * 2;
        for (let k = 0; k < 6; k++) uv.push(u[j + k]);
      }
    };
    nimm(richtung);
    if (pos.length === vorher && duenn) {
      nimm(-richtung);
      // Normalen der übernommenen Dreiecke zur Kamera drehen (Licht wie Vorderseite)
      for (let k = vorher; k < nor.length; k++) nor[k] = -nor[k];
    }
    d.dispose();
  });
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (nor.length === pos.length)
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  else g.computeVertexNormals();
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
