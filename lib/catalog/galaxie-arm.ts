/** Offene Milchstraßen-Arme und der Kamerabogen.
 * Die Einrastung bleibt: bei Winkel π/2 steht das gewählte Produkt vorn.
 * Der Radius wächst mit dem Winkel, deshalb schließt sich die Bahn nicht zum Kreis.
 */

export const ARM_E = 0.4;
const ARM_STEIGUNG = 0.72;
export const ARM_BOGEN = 2.2;
const ARM_DREH = 0.85;

export type V3 = { x: number; y: number; z: number };

export function armLage(
  ring: number,
  winkel: number,
  basis: number,
): { x: number; y: number; z: number; r: number; vorne: number } {
  const rel = Math.atan2(
    Math.sin(winkel - Math.PI / 2),
    Math.cos(winkel - Math.PI / 2),
  );
  const richtung = ring % 2 === 0 ? 1 : -1;
  const ang = Math.PI / 2 + rel * ARM_DREH * richtung;
  const r = Math.max(0.85, basis + rel * ARM_STEIGUNG * richtung);
  const y = 0.08 * Math.sin(rel * 3 + ring);
  return {
    x: Math.cos(ang) * r,
    y,
    z: Math.sin(ang) * r * ARM_E,
    r,
    vorne: (Math.sin(ang) + 1) / 2,
  };
}

/** Größter Abstand der offenen Bahn, damit die Kamera den Arm noch fasst. */
export function armMaxRadius(basis: number): number {
  return basis + ARM_BOGEN * ARM_STEIGUNG;
}

export function bahnPunkte(
  ring: number,
  basis: number,
  schritte = 140,
): [number, number, number][] {
  const punkte: [number, number, number][] = [];
  for (let i = 0; i <= schritte; i++) {
    const rel = -ARM_BOGEN + (ARM_BOGEN * 2 * i) / schritte;
    const p = armLage(ring, rel + Math.PI / 2, basis);
    punkte.push([p.x, p.y, p.z]);
  }
  return punkte;
}

/** Zwei offene Arme. Der Winkel bleibt unter einem Umlauf, der Radius wächst. */
export function staubPunkte(anzahl: number, rMax: number): Float32Array {
  const a = new Float32Array(anzahl * 3);
  const jeArm = Math.max(1, Math.ceil(anzahl / 2));
  for (let i = 0; i < anzahl; i++) {
    const arm = i % 2;
    const t = (Math.floor(i / 2) + 0.5) / jeArm;
    const rel = -ARM_BOGEN + t * ARM_BOGEN * 2;
    const richtung = arm === 0 ? 1 : -1;
    const ang = Math.PI / 2 + rel * ARM_DREH * richtung + arm * Math.PI;
    const rad = 0.85 + t * Math.max(0.4, rMax - 1.15);
    const j = Math.sin(i * 12.9898) * 0.5;
    const k = Math.cos(i * 78.233) * 0.5;
    const r = Math.max(0.45, rad + j * 0.85);
    const angJ = ang + k * 0.32;
    a[i * 3] = Math.cos(angJ) * r;
    a[i * 3 + 1] = Math.sin(rel * 4 + arm) * 0.07;
    a[i * 3 + 2] = Math.sin(angJ) * r * ARM_E;
  }
  return a;
}

/** e = 0: seitlich und höher. e = 1: die eingepasste Kamera, unverändert. */
export function kameraReise(fitted: V3, look: V3, e: number): V3 {
  const k = Math.min(1, Math.max(0, e));
  const yaw = (1 - k) * 1.15;
  const dist = 1 + (1 - k) * 0.48;
  const lift = 1 + (1 - k) * 0.32;
  const dx = fitted.x - look.x;
  const dy = fitted.y - look.y;
  const dz = fitted.z - look.z;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x: look.x + (dx * c - dz * s) * dist,
    y: look.y + dy * lift,
    z: look.z + (dx * s + dz * c) * dist,
  };
}

/** Kamera-Takt im Cryptex (Jonny 13.12.2026): Die Kamera schwingt im Takt der sich entfaltenden
 *  Scheibe zur Seite der gewählten Kategorie und fährt leicht heran; dazu eine sanfte Parallaxe
 *  zum Zeiger. entfaltung 0…1 (1 = Ruhe, dann kein Schwung), richtung −1/0/+1, zeiger −1…1. */
export function kameraTakt(
  pos: V3,
  look: V3,
  entfaltung: number,
  richtung: number,
  zeigerX = 0,
  zeigerY = 0,
): V3 {
  const f = Math.min(1, Math.max(0, entfaltung));
  const schwung = Math.sin(Math.PI * f);
  // negativer Winkel = Kamera wandert nach +x (rechts)
  const yaw = -(richtung * 0.2 * schwung + zeigerX * 0.07);
  const dist = 1 - 0.07 * schwung;
  const lift = 1 + 0.12 * schwung - zeigerY * 0.06;
  const dx = pos.x - look.x;
  const dy = pos.y - look.y;
  const dz = pos.z - look.z;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x: look.x + (dx * c - dz * s) * dist,
    y: look.y + dy * lift * dist,
    z: look.z + (dx * s + dz * c) * dist,
  };
}

export function armSelbsttest(): string[] {
  const fehler: string[] = [];
  const vorn = armLage(0, Math.PI / 2, 4);
  if (Math.abs(vorn.x) > 1e-6) fehler.push("vorn.x");
  if (vorn.z <= 0) fehler.push("vorn.z");
  if (Math.abs(vorn.vorne - 1) > 1e-6) fehler.push("vorn.vorne");
  const seite = armLage(0, 0, 4);
  if (seite.z >= vorn.z) fehler.push("seite nicht hinter vorn");
  const bahn = bahnPunkte(0, 4);
  const radien = bahn.map((p) => Math.hypot(p[0], p[2] / ARM_E));
  const spanne = Math.max(...radien) - Math.min(...radien);
  if (spanne < 1.5) fehler.push(`radius fast konstant ${spanne}`);
  const anfang = bahn[0];
  const ende = bahn[bahn.length - 1];
  const luecke = Math.hypot(
    anfang[0] - ende[0],
    anfang[1] - ende[1],
    anfang[2] - ende[2],
  );
  if (luecke < 1.5) fehler.push(`bahn schliesst sich ${luecke}`);
  const fitted = { x: 0, y: 4.2, z: 9.1 };
  const look = { x: 0, y: 0.65, z: 0 };
  const endeKam = kameraReise(fitted, look, 1);
  if (
    Math.abs(endeKam.x - fitted.x) > 1e-6 ||
    Math.abs(endeKam.z - fitted.z) > 1e-6
  )
    fehler.push("kamera e=1");
  const startKam = kameraReise(fitted, look, 0);
  if (Math.abs(startKam.x) < 0.5) fehler.push("kamera start nicht seitlich");
  if (startKam.y <= fitted.y) fehler.push("kamera start nicht hoeher");
  const staub = staubPunkte(40, 6);
  const r0 = Math.hypot(staub[0], staub[2] / ARM_E);
  const r1 = Math.hypot(staub[39 * 3], staub[39 * 3 + 2] / ARM_E);
  if (r1 <= r0) fehler.push("staubradius waechst nicht");
  return fehler;
}

/** Cryptex (01.12.2026): geschlossene Ellipse um das Logo, gleiche Einrastung (π/2 = vorn). */
export const CRYPTEX_BAHN = 4.4;

export function kreisLage(
  winkel: number,
  basis: number,
): { x: number; y: number; z: number; r: number; vorne: number } {
  return {
    x: Math.cos(winkel) * basis,
    y: 0.06 * Math.sin(winkel * 3),
    z: Math.sin(winkel) * basis * ARM_E,
    r: basis,
    vorne: (Math.sin(winkel) + 1) / 2,
  };
}

export function kreisPunkte(
  basis: number,
  schritte = 160,
): [number, number, number][] {
  const punkte: [number, number, number][] = [];
  for (let i = 0; i <= schritte; i++) {
    const p = kreisLage((i / schritte) * Math.PI * 2, basis);
    punkte.push([p.x, p.y, p.z]);
  }
  return punkte;
}
