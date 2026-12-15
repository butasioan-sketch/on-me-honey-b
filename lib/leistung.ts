/**
 * Leistungsmodus (Jonny 15.12.2026): eine gemeinsame Antwort auf „wie viel darf die Seite
 * zeichnen?“ statt eigener Erkennung in jeder Komponente.
 *
 * - "voll":  alles an (Glas-Unschärfe, Scroll-Ränge, Schatten, hohe Pixeldichte).
 * - "spar":  schwache Rechner (wenige Kerne + wenig Speicher, Datensparmodus, ältere
 *            Intel-iGPU, Software-Grafik). Bewegung bleibt, aber teure Effekte entfallen.
 *
 * Gesetzt als <html data-leistung="…">, damit CSS und 3D dieselbe Entscheidung nutzen.
 * Ein Skript im <head> entscheidet vor dem ersten Bild (kein Flackern); der WebGL-Renderer
 * kann später nur noch herabstufen. Manuell: localStorage "onme-leistung" = "spar" | "voll".
 */

export type Leistung = "voll" | "spar";

export const LEISTUNG_SPEICHER = "onme-leistung";

/** Software-Grafik oder ältere Intel-iGPU (HD Graphics 4000–6000, Iris 5100/6100). */
export function rendererIstSchwach(name: string): boolean {
  return (
    /swiftshader|llvmpipe|software|softpipe/i.test(name) ||
    /intel.*((?<!u)hd graphics( [2-6]\d{3})?\b|iris(\(tm\))? (graphics )?[56]\d{3})/i.test(
      name,
    )
  );
}

/** Läuft als Inline-Skript im <head>; muss ohne Imports auskommen. */
export const LEISTUNG_SKRIPT = `(function(){try{var d=document.documentElement,m=null;try{m=localStorage.getItem(${JSON.stringify(
  LEISTUNG_SPEICHER,
)})}catch(e){}if(m!=="spar"&&m!=="voll"){var n=navigator,c=n.hardwareConcurrency||8,r=n.deviceMemory||8,s=n.connection&&n.connection.saveData;m=(s||c<=2||(c<=4&&r<=4))?"spar":"voll"}d.dataset.leistung=m}catch(e){}})();`;

export function aktuelleLeistung(): Leistung {
  if (typeof document === "undefined") return "voll";
  return document.documentElement.dataset.leistung === "spar" ? "spar" : "voll";
}

const hoerer = new Set<(l: Leistung) => void>();

/** Nach WebGL-Erkennung herabstufen (nie hoch, eine manuelle Wahl gewinnt). */
export function stufeHerab(): void {
  if (typeof document === "undefined") return;
  let manuell: string | null = null;
  try {
    manuell = localStorage.getItem(LEISTUNG_SPEICHER);
  } catch {
    /* privat/gesperrt */
  }
  if (manuell === "voll" || aktuelleLeistung() === "spar") return;
  document.documentElement.dataset.leistung = "spar";
  hoerer.forEach((f) => f("spar"));
}

export function beobachteLeistung(f: (l: Leistung) => void): () => void {
  hoerer.add(f);
  return () => {
    hoerer.delete(f);
  };
}

/** Renderer-Name aus einem WebGL-Kontext (leer, wenn nicht lesbar). */
export function rendererName(
  ctx: WebGLRenderingContext | WebGL2RenderingContext,
): string {
  try {
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    return String(
      ext
        ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : ctx.getParameter(ctx.RENDERER),
    );
  } catch {
    return "";
  }
}
