"use client";

// Waben-Cryptex (Jonny 16.12.2026, docs/WABEN-CRYPTEX-KONZEPT.md): ersetzt die 3D-Walze.
// Je Kategorie eine Honigwabe als Cryptex-Ring: beim Laden ploppen die Waben nacheinander auf
// und rollen ein (Inhalt wechselt bei jeder halben Umdrehung), beim Wählen rollt die Wabe,
// rastet golden ein und schickt einen Lichtpuls zur Bühne. HTML + CSS-3D, kein WebGL.
// Schnittstelle wie die alte Walze: ringe, aktiv, onWaehle – der Zustand bleibt in ProduktGalaxie.

import { useCallback, useEffect, useRef, useState } from "react";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import { akzentFuer } from "@/lib/catalog/galaxie-farben";
import { kurzname, zeichneSymbol } from "./Cryptex";

const ausrollen = (t: number) => 1 - Math.pow(1 - t, 3);
const zwei = (z: number) => String(z).padStart(2, "0");

export function WabenCryptex({
  ringe,
  aktiv,
  onWaehle,
  angehalten = false,
  beschriftung,
  label,
  onVorlauf,
}: {
  ringe: GalaxieRing[];
  aktiv: number;
  onWaehle: (ring: number) => void;
  /** Finger/Maus/Fokus auf einer Wabe: Modell dieser Kategorie schon vorladen */
  onVorlauf?: (ring: number) => void;
  /** „Bewegung anhalten“: Waben wechseln ohne Rollen */
  angehalten?: boolean;
  /** Vorlesetext je Wabe, z. B. „Tassen, 13 Produkte“ */
  beschriftung: (r: GalaxieRing) => string;
  /** Name der Wabenleiste für Screenreader */
  label: string;
}) {
  const wurzel = useRef<HTMLDivElement>(null);
  const knoepfe = useRef<(HTMLButtonElement | null)[]>([]);
  const prismen = useRef<(HTMLSpanElement | null)[]>([]);
  const symbole = useRef<(HTMLCanvasElement | null)[]>([]);
  const zahlen = useRef<(HTMLSpanElement | null)[]>([]);
  const namen = useRef<(HTMLSpanElement | null)[]>([]);
  const laeufe = useRef<number[]>([]);
  const angehaltenRef = useRef(angehalten);
  useEffect(() => {
    angehaltenRef.current = angehalten;
  }, [angehalten]);
  const aktivStart = useRef(aktiv);
  const aktivRef = useRef(aktiv);
  const [intro, setIntro] = useState(false);
  const [puls, setPuls] = useState<{ x: number; y: number; n: number } | null>(
    null,
  );
  const wisch = useRef<{ i: number; y: number; gewischt: boolean } | null>(
    null,
  );

  /** Keine Bewegung: reduzierte Bewegung, Sparmodus oder „Bewegung anhalten“ */
  const still = useCallback(
    () =>
      angehaltenRef.current ||
      document.documentElement.dataset.leistung === "spar" ||
      !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  /** Wabe i zeigt den Inhalt von Kategorie j (beim Rollen wandern fremde Kategorien durch) */
  const zeige = useCallback(
    (i: number, j: number) => {
      const r = ringe[j];
      if (!r) return;
      const c = symbole.current[i];
      if (c) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const px = Math.max(32, Math.round(c.clientWidth * dpr));
        if (c.width !== px) c.width = c.height = px;
        const g = c.getContext("2d");
        if (g) {
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, px, px);
          const s = px / 108;
          g.setTransform(s, 0, 0, s, px / 2, px / 2);
          // Gold für alle, Blütenfarbe nur für die aktive Wabe (ruhiger Farbklang)
          const farbe =
            i === j && i === aktivRef.current ? akzentFuer(r.slug) : "#e9b547";
          zeichneSymbol(g, r.slug, farbe, 6 * dpr);
        }
      }
      const z = zahlen.current[i];
      if (z) z.textContent = zwei(r.anzahl);
      const nm = namen.current[i];
      if (nm) nm.textContent = kurzname(r);
    },
    [ringe],
  );

  /** Wabe i um `halbe` halbe Umdrehungen rollen (Vorzeichen = Richtung), dann eigener Inhalt */
  const rolle = useCallback(
    (
      i: number,
      halbe: number,
      dauer: number,
      verzoegerung = 0,
      fertig?: () => void,
    ) => {
      const el = prismen.current[i];
      cancelAnimationFrame(laeufe.current[i]);
      if (!el) return;
      const n = ringe.length;
      const richtung = Math.sign(halbe) || 1;
      const ziel = Math.abs(halbe) * 180;
      const t0 = performance.now() + verzoegerung;
      let stufe = 0;
      const schritt = (t: number) => {
        const p = Math.max(0, Math.min(1, (t - t0) / dauer));
        const a = ausrollen(p) * ziel;
        const k = Math.floor((a + 90) / 180);
        if (k !== stufe) {
          stufe = k;
          // unterwegs fremde Kategorien, zuletzt die eigene
          let j = (i + k * 3) % n;
          if (j === i) j = (j + 1) % n;
          zeige(i, k >= Math.abs(halbe) ? i : j);
        }
        el.style.transform = `rotateX(${richtung * (a - k * 180)}deg)`;
        if (p < 1) {
          laeufe.current[i] = requestAnimationFrame(schritt);
        } else {
          el.style.transform = "";
          zeige(i, i);
          fertig?.();
        }
      };
      laeufe.current[i] = requestAnimationFrame(schritt);
    },
    [ringe.length, zeige],
  );

  /** Einrasten: Goldglühen, kurzer Tick, Lichtpuls von der Wabe zur Bühne */
  const einrasten = useCallback((i: number) => {
    const b = knoepfe.current[i];
    const w = wurzel.current;
    if (!b || !w) return;
    b.classList.remove("rastet");
    void b.offsetWidth; // Animation neu starten
    b.classList.add("rastet");
    try {
      navigator.vibrate?.(10);
    } catch {
      /* ohne Nutzergeste verweigert */
    }
    const rb = b.getBoundingClientRect();
    const rw = w.getBoundingClientRect();
    setPuls({
      x: rb.left - rw.left + rb.width / 2,
      y: rb.bottom - rw.top - rb.height * 0.12,
      n: Date.now(),
    });
  }, []);

  // Beim Einhängen: Inhalte malen, dann Auftritt (aufploppen + einrollen)
  useEffect(() => {
    ringe.forEach((_, i) => zeige(i, i));
    if (still()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntro(true);
    ringe.forEach((_, i) =>
      rolle(i, 4 + (i % 3), 2600, 450 + i * 200, () => {
        if (i === aktivStart.current) einrasten(i);
      }),
    );
    const aus = window.setTimeout(
      () => setIntro(false),
      450 + ringe.length * 100 + 300,
    );
    const l = laeufe.current;
    return () => {
      window.clearTimeout(aus);
      l.forEach((id) => cancelAnimationFrame(id));
    };
    // nur beim Einhängen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Kategorie gewechselt (Wabe, Pfeile über die Kategoriegrenze, Tastatur): Wabe rollt mit
  const vorher = useRef(aktiv);
  useEffect(() => {
    if (vorher.current === aktiv) return;
    const runter = aktiv < vorher.current;
    const alt = vorher.current;
    vorher.current = aktiv;
    aktivRef.current = aktiv;
    zeige(alt, alt); // vorige Wabe wieder in Gold
    if (still()) {
      zeige(aktiv, aktiv);
      return;
    }
    rolle(aktiv, runter ? -2 : 2, 750, 0, () => einrasten(aktiv));
  }, [aktiv, rolle, zeige, einrasten, still]);

  const waehle = (i: number, richtung = 1) => {
    if (i === aktiv) {
      // schon gewählt: nur spielen
      if (still()) return;
      rolle(i, 2 * richtung, 750, 0, () => einrasten(i));
      return;
    }
    onWaehle(i);
  };

  return (
    <div
      ref={wurzel}
      className={`waben${intro ? " intro" : ""}`}
      role="group"
      aria-label={label}
      onKeyDown={(e) => {
        const i = knoepfe.current.findIndex((b) => b === e.target);
        if (i < 0) return;
        const m = ringe.length;
        let neu = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") neu = (i + 1) % m;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
          neu = (i + m - 1) % m;
        if (neu < 0) return;
        e.preventDefault();
        knoepfe.current[neu]?.focus();
      }}
    >
      {ringe.map((r, i) => (
        <button
          key={r.id}
          ref={(el) => {
            knoepfe.current[i] = el;
          }}
          type="button"
          className={`wabe${i === aktiv ? " ist-aktiv" : ""}`}
          style={
            {
              "--i": i,
              "--akzent": akzentFuer(r.slug),
            } as React.CSSProperties
          }
          aria-label={beschriftung(r)}
          aria-pressed={i === aktiv}
          title={r.name}
          onPointerDown={(e) => {
            wisch.current = { i, y: e.clientY, gewischt: false };
            onVorlauf?.(i);
          }}
          onPointerEnter={() => onVorlauf?.(i)}
          onFocus={() => onVorlauf?.(i)}
          onPointerMove={(e) => {
            const w = wisch.current;
            if (w && w.i === i && Math.abs(e.clientY - w.y) > 14)
              w.gewischt = true;
          }}
          onPointerUp={(e) => {
            const w = wisch.current;
            if (!w || w.i !== i || !w.gewischt) return;
            // Wischen auf/ab: diese Wabe rollt in Wischrichtung und wird gewählt
            waehle(i, e.clientY < w.y ? 1 : -1);
          }}
          onClick={() => {
            const w = wisch.current;
            wisch.current = null;
            if (w?.gewischt) return;
            waehle(i);
          }}
          onAnimationEnd={(e) => {
            if (e.animationName === "wabe-rast")
              e.currentTarget.classList.remove("rastet");
          }}
        >
          <span
            className="wabe-prisma"
            ref={(el) => {
              prismen.current[i] = el;
            }}
          >
            <span className="wabe-kante" aria-hidden="true" />
            <span className="wabe-front" aria-hidden="true">
              <span className="wabe-innen">
                <canvas
                  className="wabe-symbol"
                  ref={(el) => {
                    symbole.current[i] = el;
                  }}
                />
                <span
                  className="wabe-zahl"
                  ref={(el) => {
                    zahlen.current[i] = el;
                  }}
                >
                  {zwei(r.anzahl)}
                </span>
                <span
                  className="wabe-name"
                  ref={(el) => {
                    namen.current[i] = el;
                  }}
                >
                  {kurzname(r)}
                </span>
              </span>
            </span>
          </span>
        </button>
      ))}
      {puls && (
        <span
          key={puls.n}
          className="waben-puls"
          style={{ left: puls.x, top: puls.y }}
          aria-hidden="true"
          onAnimationEnd={() => setPuls(null)}
        />
      )}
    </div>
  );
}
