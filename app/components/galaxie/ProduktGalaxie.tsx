"use client";

// Produkt-Galaxie (Jonny 29.11.2026): Logo in der Mitte, Kategorien als drehbare goldene Bahnen.
// Bedienung: ziehen (Maus/Finger), Pfeile, Kategorie-Knöpfe, Tastatur ←/→. Die Produktkarte und
// alle Bedienelemente sind normales HTML (barrierefrei, ohne WebGL nutzbar).
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import { formatEuro } from "@/lib/format-price";

const GalaxieSzene = dynamic(() => import("./GalaxieSzene"), { ssr: false });

const FARBE: Record<string, string> = { weiss: "Weiß", schwarz: "Schwarz" };
const ZWEI_PI = Math.PI * 2;

export default function ProduktGalaxie({
  ringe,
  startRing = 0,
  einzeln = false,
  titel,
  untertitel,
  kicker,
  ebene = "h1",
  cryptex = false,
}: {
  ringe: GalaxieRing[];
  startRing?: number;
  /** Kategorieseite: nur ein Ring, alle Produkte */
  einzeln?: boolean;
  titel: string;
  untertitel: string;
  kicker: string;
  /** Überschriftenebene (Startseite: h2, dort trägt der Hero die h1) */
  ebene?: "h1" | "h2";
  /** Startseite (Jonny 01.12.2026): Kategorien als Cryptex-Scheiben; Klick kippt die
   *  Scheibe zur Umlaufbahn mit allen Produkten der Kategorie. */
  cryptex?: boolean;
}) {
  const maxProRing = einzeln || cryptex ? 40 : 8;
  const [aktiv, setAktiv] = useState(startRing);
  const [offen, setOffen] = useState(false);
  /** Cryptex steht geschlossen: Pfeile und Karte wählen Kategorien, nicht Produkte */
  const zu = cryptex && !offen;
  // vorne = Winkel π/2 (zur Kamera); Produkt k steht vorne bei Drehung π/2 − 2πk/n
  const vorneWinkel = useCallback(
    (ring: number, k: number) => {
      const n = Math.min(ringe[ring].produkte.length, maxProRing);
      return Math.PI / 2 - (k / n) * ZWEI_PI;
    },
    [ringe, maxProRing],
  );
  // inaktive Ringe um einen halben Produktabstand versetzt: vorne steht dort eine Lücke,
  // sonst stünden die vordersten Medaillons aller Ringe als Säule hintereinander
  const [drehung, setDrehung] = useState<number[]>(() =>
    ringe.map((r, i) =>
      i === startRing
        ? vorneWinkel(i, 0)
        : vorneWinkel(i, 0) + Math.PI / Math.min(r.produkte.length, maxProRing),
    ),
  );
  const [vorne, setVorne] = useState<number[]>(() => ringe.map(() => 0));
  // Eigendrehung nur, solange die Galaxie im Bild ist
  const sektion = useRef<HTMLElement>(null);
  const [sichtbar, setSichtbar] = useState(false);
  useEffect(() => {
    const el = sektion.current;
    if (!el) return;
    // Erst nach der Hydration: davor gehen Klicks (Firefox, langsame CI) verloren.
    el.setAttribute("data-bereit", "1");
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => setSichtbar(e.isIntersecting),
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const zieht = useRef<{ x: number; d: number; bewegt: boolean } | null>(null);
  const anim = useRef<number | null>(null);

  const n = Math.min(ringe[aktiv].produkte.length, maxProRing);
  const produkt = ringe[aktiv].produkte[vorne[aktiv] ?? 0];

  // aktueller Winkel für Animationen (ohne Seiteneffekte im State-Updater)
  const drehungRef = useRef(drehung);
  // Zielwinkel je Ring (eingerastet), Basis für Weiter/Zurück
  const zielRef = useRef<number[]>([...drehung]);
  useEffect(() => {
    drehungRef.current = drehung;
  }, [drehung]);

  /** Sanft auf Zielwinkel drehen (ease-out) */
  const dreheZu = useCallback((ring: number, ziel: number) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const setze = (w: number) =>
      setDrehung((a) => {
        const neu = [...a];
        neu[ring] = w;
        return neu;
      });
    const reduziert =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduziert) {
      setze(ziel);
      return;
    }
    const start = drehungRef.current[ring];
    const t0 = performance.now();
    const schritt = (t: number) => {
      const p = Math.min(1, (t - t0) / 420);
      setze(start + (ziel - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) anim.current = requestAnimationFrame(schritt);
    };
    anim.current = requestAnimationFrame(schritt);
  }, []);

  /** Nächstes Produkt nach vorne holen (Drehung einrasten) */
  const einrasten = useCallback(
    (ring: number, winkel: number) => {
      const m = Math.min(ringe[ring].produkte.length, maxProRing);
      const schritt = ZWEI_PI / m;
      // k mit vorneWinkel(k) ≈ winkel (modulo 2π)
      const roh = Math.round((Math.PI / 2 - winkel) / schritt);
      const k = ((roh % m) + m) % m;
      const ziel = Math.PI / 2 - roh * schritt;
      zielRef.current[ring] = ziel;
      setVorne((v) => {
        const neu = [...v];
        neu[ring] = k;
        return neu;
      });
      dreheZu(ring, ziel);
    },
    [ringe, maxProRing, dreheZu],
  );

  // vom ZIEL der laufenden Drehung aus weiterzählen, nicht vom Zwischenwinkel –
  // sonst springt schnelles Klicken während der Animation zwei Produkte weit
  const weiter = useCallback(
    (richtung: 1 | -1) => {
      if (zu) {
        setAktiv((a) => (a + richtung + ringe.length) % ringe.length);
        return;
      }
      const basis = zielRef.current[aktiv] ?? drehungRef.current[aktiv];
      einrasten(aktiv, basis - richtung * (ZWEI_PI / n));
    },
    [aktiv, n, einrasten, zu, ringe.length],
  );

  /** Scheibe öffnen: Kategorie wählen, vorderes Produkt einrasten, Bahn entfalten */
  const oeffne = useCallback(
    (ring: number) => {
      setAktiv(ring);
      setOffen(true);
      einrasten(ring, drehungRef.current[ring]);
    },
    [einrasten],
  );

  const waehle = useCallback(
    (ring: number, k: number) => {
      if (zieht.current?.bewegt) return; // Ziehen ist kein Klick
      setAktiv(ring);
      const ziel = vorneWinkel(ring, k);
      // kürzester Weg zum Ziel
      const d =
        ((((ziel - drehung[ring]) % ZWEI_PI) + 3 * Math.PI) % ZWEI_PI) -
        Math.PI;
      einrasten(ring, drehung[ring] + d);
    },
    [drehung, einrasten, vorneWinkel],
  );

  useEffect(
    () => () => {
      if (anim.current) cancelAnimationFrame(anim.current);
    },
    [],
  );

  // Ziehen: waagerecht drehen, senkrecht scrollen lassen (touch-action: pan-y)
  const runter = (e: React.PointerEvent) => {
    if (zu) return; // geschlossen: Klicks gehören den Scheiben
    if (anim.current) cancelAnimationFrame(anim.current);
    zieht.current = { x: e.clientX, d: drehung[aktiv], bewegt: false };
  };
  const bewegen = (e: React.PointerEvent) => {
    const z = zieht.current;
    if (!z) return;
    const dx = e.clientX - z.x;
    if (Math.abs(dx) > 4) z.bewegt = true;
    if (!z.bewegt) return;
    setDrehung((alt) => {
      const neu = [...alt];
      neu[aktiv] = z.d + dx * 0.006;
      return neu;
    });
  };
  const hoch = () => {
    const z = zieht.current;
    if (z?.bewegt) einrasten(aktiv, drehung[aktiv]);
    // Klick-Sperre erst nach dem Klick-Ereignis lösen
    setTimeout(() => (zieht.current = null), 0);
  };

  const ziel = produkt
    ? einzeln || cryptex
      ? {
          href: produkt.href,
          text: produkt.kaufbar ? "Jetzt gestalten" : "Ansehen",
        }
      : { href: `/categories/${ringe[aktiv].id}`, text: "Kategorie entdecken" }
    : null;

  const produkteText = (z: number) =>
    `${z} ${z === 1 ? "Produkt" : "Produkte"}`;

  return (
    <section
      ref={sektion}
      className={`galaxie${einzeln ? " galaxie-einzeln" : ""}${cryptex ? " galaxie-cryptex" : ""}`}
      data-cryptex={cryptex ? (offen ? "offen" : "zu") : undefined}
      aria-roledescription="Produkt-Galaxie"
      aria-label={titel}
      tabIndex={0}
      data-testid="produkt-galaxie"
      onKeyDown={(e) => {
        if (cryptex && e.key === "Escape" && offen) {
          e.preventDefault();
          setOffen(false);
        } else if (zu && e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          oeffne(aktiv);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          weiter(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          weiter(-1);
        }
      }}
    >
      {/* Zone 1: Titel */}
      <header className="galaxie-kopf">
        <p className="galaxie-kicker">{kicker}</p>
        {ebene === "h1" ? (
          <h1 className="galaxie-titel">{titel}</h1>
        ) : (
          <h2 className="galaxie-titel">{titel}</h2>
        )}
        <p className="galaxie-unter">{untertitel}</p>
      </header>

      {/* Zone 2: 3D-Bühne (Kamera passt sich der Größe an, nichts überlappt) */}
      <div className="galaxie-mitte">
        <div
          className="galaxie-buehne"
          onPointerDown={runter}
          onPointerMove={bewegen}
          onPointerUp={hoch}
          onPointerCancel={hoch}
          onPointerLeave={() => zieht.current && hoch()}
        >
          <GalaxieSzene
            ringe={ringe}
            aktiv={aktiv}
            drehung={drehung}
            einzeln={einzeln}
            maxProRing={maxProRing}
            sichtbar={sichtbar}
            reise={zu ? "zu" : `${aktiv}-${vorne[aktiv] ?? 0}`}
            onWaehle={waehle}
            cryptex={
              cryptex
                ? {
                    offen,
                    onOeffne: oeffne,
                    istGezogen: () => !!zieht.current?.bewegt,
                  }
                : undefined
            }
          />
        </div>
        {cryptex && offen && (
          <button
            type="button"
            className="galaxie-zurueck"
            onClick={() => setOffen(false)}
          >
            <span aria-hidden="true">‹</span> Zurück zum Cryptex
          </button>
        )}
      </div>

      {/* Zone 3: Produktkarte, Kategorien, Hinweis */}
      <div className="galaxie-fuss">
        {zu && (
          <div className="galaxie-zeile">
            <button
              type="button"
              className="galaxie-pfeil"
              aria-label="Vorherige Kategorie"
              onClick={() => weiter(-1)}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <div
              className="galaxie-karte"
              data-testid="galaxie-karte"
              aria-live="polite"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="galaxie-karte-bild"
                src={ringe[aktiv].produkte[0].medaillon}
                alt=""
                width={88}
                height={88}
              />
              <div className="galaxie-karte-text">
                <p className="galaxie-karte-kat">
                  Scheibe {String(aktiv + 1).padStart(2, "0")} von{" "}
                  {ringe.length}
                </p>
                <p className="galaxie-karte-name">{ringe[aktiv].name}</p>
                <p className="galaxie-karte-preis">
                  ab{" "}
                  {formatEuro(
                    Math.min(...ringe[aktiv].produkte.map((p) => p.preis)),
                    "de",
                  )}
                </p>
                <p className="galaxie-karte-pangv">
                  {produkteText(ringe[aktiv].anzahl)} · inkl. MwSt., zzgl.{" "}
                  <Link href="/versand">Versandkosten</Link>
                </p>
              </div>
              <button
                type="button"
                className="galaxie-knopf"
                onClick={() => oeffne(aktiv)}
              >
                Scheibe öffnen
              </button>
            </div>
            <button
              type="button"
              className="galaxie-pfeil"
              aria-label="Nächste Kategorie"
              onClick={() => weiter(1)}
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
        {!zu && produkt && ziel && (
          <div className="galaxie-zeile">
            <button
              type="button"
              className="galaxie-pfeil"
              aria-label="Vorheriges Produkt"
              onClick={() => weiter(-1)}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <div
              className="galaxie-karte"
              data-testid="galaxie-karte"
              aria-live="polite"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="galaxie-karte-bild"
                src={produkt.medaillon}
                alt=""
                width={88}
                height={88}
              />
              <div className="galaxie-karte-text">
                {!einzeln && (
                  <p className="galaxie-karte-kat">
                    {cryptex ? (
                      <Link href={`/categories/${ringe[aktiv].id}`}>
                        {ringe[aktiv].name} ·{" "}
                        {produkteText(ringe[aktiv].anzahl)}
                      </Link>
                    ) : (
                      <>
                        {ringe[aktiv].name} ·{" "}
                        {produkteText(ringe[aktiv].anzahl)}
                      </>
                    )}
                  </p>
                )}
                <p className="galaxie-karte-name">{produkt.name}</p>
                <p className="galaxie-karte-preis">
                  {formatEuro(produkt.preis, "de")}
                </p>
                <p className="galaxie-karte-pangv">
                  inkl. MwSt., zzgl. <Link href="/versand">Versandkosten</Link>
                </p>
                <p className="galaxie-farben">
                  {produkt.farben.map((f) => (
                    <i
                      key={f}
                      className={`galaxie-farbe galaxie-farbe-${f}`}
                      aria-hidden="true"
                    />
                  ))}
                  {produkt.farben.map((f) => FARBE[f]).join(" · ")}
                  {!produkt.kaufbar && <em>Bald verfügbar</em>}
                </p>
              </div>
              <Link href={ziel.href} className="galaxie-knopf">
                {ziel.text}
              </Link>
            </div>
            <button
              type="button"
              className="galaxie-pfeil"
              aria-label="Nächstes Produkt"
              onClick={() => weiter(1)}
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}

        <nav className="galaxie-kategorien" aria-label="Kategorien">
          {ringe.map((r, i) =>
            einzeln ? (
              <Link
                key={r.id}
                href={`/categories/${r.id}`}
                className={`galaxie-pille${i === aktiv ? " aktiv" : ""}`}
                aria-current={i === aktiv ? "page" : undefined}
              >
                {r.name}
              </Link>
            ) : (
              <button
                key={r.id}
                type="button"
                className={`galaxie-pille${i === aktiv ? " aktiv" : ""}`}
                aria-pressed={i === aktiv}
                onClick={() => {
                  if (cryptex) {
                    oeffne(i);
                    return;
                  }
                  setAktiv(i);
                  // nächstes Produkt dieses Rings nach vorne holen
                  einrasten(i, drehungRef.current[i]);
                }}
              >
                {r.name}
              </button>
            ),
          )}
        </nav>

        <p className="galaxie-hinweis" aria-hidden="true">
          {zu
            ? "Tippe auf eine Scheibe, um sie zu öffnen"
            : "Zum Drehen ziehen oder wischen"}
        </p>
      </div>
    </section>
  );
}
