"use client";

// Produkt-Galaxie (Jonny 29.11.2026): Logo in der Mitte, Kategorien als drehbare goldene Bahnen.
// Bedienung: ziehen (Maus/Finger), Pfeile, Kategorie-Knöpfe, Tastatur ←/→. Die Produktkarte und
// alle Bedienelemente sind normales HTML (barrierefrei, ohne WebGL nutzbar).
import Walze from "@/app/components/Walze";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { GalaxieRing } from "@/lib/catalog/galaxie";
import { formatEuro } from "@/lib/format-price";
import { akzentFuer } from "@/lib/catalog/galaxie-farben";
import { WALZE } from "@/lib/catalog/galaxie-texte";
import { WabenCryptex } from "./WabenCryptex";
import { modellPfad } from "@/lib/catalog/modell-pfad";
import { merkeErsteFarben } from "@/lib/catalog/rohling-farbe";
import type { Locale } from "@/lib/i18n";

// Vorladen (16.12.2026): Modelle, die gleich gebraucht werden, schon in den Browser-Cache holen,
// damit das Produkt nach dem Tippen ohne Wartezeit aufsteigt. Nicht bei Datensparmodus (Sparbetrieb
// darf vorladen: kostet Netz, nicht Rechenzeit – schwache Geräte gewinnen am meisten).
const vorgeladen = new Set<string>();
function vorladen(sku: string | undefined) {
  if (!sku || vorgeladen.has(sku) || typeof window === "undefined") return;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return;
  vorgeladen.add(sku);
  fetch(modellPfad(sku), { priority: "low" } as RequestInit)
    // Antwort ganz lesen, sonst landet sie nicht vollständig im Cache
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
    .catch(() => vorgeladen.delete(sku));
}

const GalaxieSzene = dynamic(() => import("./GalaxieSzene"), {
  ssr: false,
  loading: () => <div className="galaxie-laden" aria-hidden="true" />,
});

/** Scheitert WebGL, zeigt die Bühne das Produktfoto – Karte, Pfeile und Kategorien bleiben bedienbar. */
class BuehnenSchutz extends Component<
  { children: ReactNode; ersatz?: ReactNode },
  { fehler: boolean }
> {
  state = { fehler: false };
  static getDerivedStateFromError() {
    return { fehler: true };
  }
  render() {
    return this.state.fehler
      ? (this.props.ersatz ?? null)
      : this.props.children;
  }
}

/** Kann der Browser überhaupt WebGL? (abgeschaltet, alte Geräte, manche Firmen-PCs) */
function hatWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Ersatzbühne ohne WebGL (15.12.2026): Produktfoto mittig statt leerer Fläche. */
function FotoBuehne({ src, name }: { src: string; name: string }) {
  return (
    <div className="galaxie-foto-buehne" data-testid="galaxie-foto-buehne">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={name} />
    </div>
  );
}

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
  fokus = false,
  sprache = "de",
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
  /** Startseite (Jonny 01.12.2026): Kategorien als Cryptex-Scheiben über der Umlaufbahn;
   *  eine Scheibe wählen kippt sie zur Bahn mit allen Produkten der Kategorie. */
  cryptex?: boolean;
  /** Startseite (Jonny 15.12.2026, Mockup v2): nur das Produkt zählt. Titel nur für
   *  Screenreader, keine Preiskarte, keine Kategorie-Pillen; unter der Bühne nur Name,
   *  „Gestalten →“ und „Bewegung anhalten“. Die Pfeile sitzen links und rechts der Scheibe. */
  fokus?: boolean;
  /** Sprache der Bedientexte (Startseite reicht die Besucher-Sprache durch) */
  sprache?: Locale;
}) {
  const maxProRing = einzeln || cryptex ? 40 : 8;
  const [aktiv, setAktiv] = useState(startRing);
  const aktivRef = useRef(aktiv);
  useEffect(() => {
    aktivRef.current = aktiv;
  }, [aktiv]);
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
  // Drehung je Ring als Ref (Quelle der Wahrheit): Animation und Ziehen schreiben hier hinein
  // und lösen nur ein neues WebGL-Bild aus – kein React-Re-Render pro Bild.
  const [startDrehung] = useState(() =>
    ringe.map((r, i) =>
      i === startRing
        ? vorneWinkel(i, 0)
        : vorneWinkel(i, 0) + Math.PI / Math.min(r.produkte.length, maxProRing),
    ),
  );
  const drehung = useRef<number[]>([...startDrehung]);
  /** von der Szene gesetzt: ein neues Bild anfordern (frameloop "demand") */
  const zeichne = useRef<(() => void) | null>(null);
  const [angehalten, setAngehalten] = useState(false);
  // Anstupser (Themen-Vorlage 8): Geste beim ersten Besuch sichtbar
  const [stupst, setStupst] = useState(false);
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
  // Zug, der auf einer Cryptex-Scheibe beginnt, dreht nicht die Bahn darunter
  const aufScheibe = useRef(false);
  // Zeitpunkt des letzten Maus-Drucks auf einen Pfeil (Firefox-Fix, kein Doppelschritt)
  const mausPfeil = useRef(0);
  const anim = useRef<number | null>(null);

  const n = Math.min(ringe[aktiv].produkte.length, maxProRing);
  const produkt = ringe[aktiv].produkte[vorne[aktiv] ?? 0];
  // Nachbarn vorladen, sobald das Produkt steht (nach 1,5 s, um den eigenen Ladevorgang nicht zu bremsen)
  const vorneHier = vorne[aktiv] ?? 0;
  useEffect(() => {
    const liste = ringe[aktiv]?.produkte ?? [];
    const m = Math.min(liste.length, maxProRing);
    if (m < 2) return;
    const zeit = window.setTimeout(() => {
      vorladen(liste[(vorneHier + 1) % m]?.sku);
      vorladen(liste[(vorneHier - 1 + m) % m]?.sku);
    }, 1500);
    return () => window.clearTimeout(zeit);
  }, [ringe, aktiv, vorneHier, maxProRing]);
  // Einrasten spürbar machen (Jonny 16.12.2026): kurzer Tick, wenn ein neues Produkt vorn steht.
  // Nicht beim ersten Anzeigen; Browser ohne Geste/Vibration bleiben still.
  const ersteSku = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!produkt) return;
    if (ersteSku.current === undefined) {
      ersteSku.current = produkt.sku;
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    try {
      navigator.vibrate?.(9);
    } catch {
      /* ohne Nutzergeste verweigert */
    }
  }, [produkt]);
  const T = WALZE[sprache];
  // vor dem ersten Laden der Modelle: Rohlingfarbe je SKU (idempotent, keine Darstellung)
  merkeErsteFarben(ringe);
  // nach dem Einhängen prüfen (SSR kennt kein WebGL)
  const [ohneWebGL, setOhneWebGL] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!hatWebGL()) setOhneWebGL(true);
  }, []);

  // Zielwinkel je Ring (eingerastet), Basis für Weiter/Zurück
  const zielRef = useRef<number[]>([...startDrehung]);

  /** Sanft auf Zielwinkel drehen (ease-out) */
  const dreheZu = useCallback(
    (ring: number, ziel: number) => {
      if (anim.current) cancelAnimationFrame(anim.current);
      const setze = (w: number) => {
        drehung.current[ring] = w;
        zeichne.current?.();
      };
      const reduziert =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduziert) {
        setze(ziel);
        return;
      }
      const start = drehung.current[ring];
      const t0 = performance.now();
      const schritt = (t: number) => {
        const p = Math.min(1, (t - t0) / 420);
        setze(start + (ziel - start) * (1 - Math.pow(1 - p, 3)));
        if (p < 1) anim.current = requestAnimationFrame(schritt);
      };
      anim.current = requestAnimationFrame(schritt);
    },
    [drehung],
  );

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
      const basis = zielRef.current[aktiv] ?? drehung.current[aktiv];
      if (cryptex && ringe.length > 1) {
        // Über die Kategoriegrenze blättern (Waben-Cryptex): nach dem letzten Produkt kommt
        // die nächste Kategorie, vor dem ersten die vorige – ihre Wabe rollt mit.
        const roh = Math.round((Math.PI / 2 - basis) / (ZWEI_PI / n));
        const k = ((roh % n) + n) % n;
        if ((richtung === 1 && k === n - 1) || (richtung === -1 && k === 0)) {
          const m = ringe.length;
          const ring = (aktiv + richtung + m) % m;
          const ende = Math.min(ringe[ring].produkte.length, maxProRing) - 1;
          setAktiv(ring);
          const ziel = vorneWinkel(ring, richtung === 1 ? 0 : ende);
          const d =
            ((((ziel - drehung.current[ring]) % ZWEI_PI) + 3 * Math.PI) %
              ZWEI_PI) -
            Math.PI;
          einrasten(ring, drehung.current[ring] + d);
          return;
        }
      }
      einrasten(aktiv, basis - richtung * (ZWEI_PI / n));
    },
    [aktiv, n, einrasten, cryptex, ringe, maxProRing, vorneWinkel, drehung],
  );

  /** Scheibe wählen: Kategorie wechseln, vorderes Produkt einrasten, Bahn entfaltet sich */
  const waehleScheibe = useCallback(
    (ring: number) => {
      setAktiv(ring);
      // immer das erste Produkt der Kategorie nach vorn, auf dem kürzesten Weg
      // (der halbe Versatz ruhender Bahnen ließe die Rundung sonst kippen)
      const jetzt = drehung.current[ring];
      const d =
        ((((vorneWinkel(ring, 0) - jetzt) % ZWEI_PI) + 3 * Math.PI) % ZWEI_PI) -
        Math.PI;
      einrasten(ring, jetzt + d);
    },
    [einrasten, vorneWinkel, drehung],
  );

  // Anstupser beim ersten Besuch (Jonny 17.12.2026: Animation erklärt statt Text):
  // bleibt die Bühne ein paar Sekunden unberührt, schnippt die Bahn ein Stück weiter und
  // federt zurück – der Pollenstrom leuchtet dabei von selbst auf. Nur einmal je Gerät,
  // nie bei „Bewegung reduzieren“, sofort vergessen bei der ersten eigenen Bewegung.
  useEffect(() => {
    if (einzeln || typeof window === "undefined") return;
    let gesehen = false;
    try {
      gesehen = localStorage.getItem("onme-angestupst") === "1";
    } catch {}
    if (
      gesehen ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const merken = () => {
      try {
        localStorage.setItem("onme-angestupst", "1");
      } catch {}
    };
    let raf = 0;
    let aus: ReturnType<typeof setTimeout> | undefined;
    // nur eigene Bewegung der Bahn zählt – nicht etwa der Klick auf den Cookie-Hinweis
    const selbst = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      } else if (
        !(e.target instanceof Element) ||
        !e.target.closest(
          ".galaxie-buehne, .galaxie-pfeil, .wabe, .galaxie-pille, .galaxie-knopf",
        )
      )
        return;
      merken();
      stop();
    };
    const stop = () => {
      clearTimeout(start);
      clearTimeout(warten);
      clearTimeout(aus);
      cancelAnimationFrame(raf);
      setStupst(false);
      ["pointerdown", "keydown"].forEach((t) =>
        window.removeEventListener(t, selbst),
      );
    };
    ["pointerdown", "keydown"].forEach((t) =>
      window.addEventListener(t, selbst, { passive: true }),
    );
    let warten: ReturnType<typeof setTimeout> | undefined;
    const anstossen = () => {
      const ring = aktivRef.current;
      const w0 = drehung.current[ring];
      const m = Math.min(ringe[ring]?.produkte.length ?? 1, maxProRing);
      const weit = -(ZWEI_PI / Math.max(m, 1)) * 0.42; // gut ein Drittel zum nächsten Produkt
      const t0 = performance.now();
      setStupst(true);
      merken();
      const schritt = (t: number) => {
        const p = Math.min(1, (t - t0) / 1600);
        // schnell hin, gedämpft zurückfedern (endet exakt auf dem Ausgangswinkel)
        const f =
          Math.sin(Math.PI * Math.min(1, p * 2.2)) * Math.pow(1 - p, 1.6);
        drehung.current[ring] = w0 + weit * (p < 1 ? f : 0);
        zeichne.current?.();
        if (p < 1) raf = requestAnimationFrame(schritt);
      };
      raf = requestAnimationFrame(schritt);
      aus = setTimeout(() => setStupst(false), 2600);
    };
    // erst wenn der Cookie-Hinweis beantwortet ist – sonst liegt er über der Geste
    const bereit = () => {
      let offen = true;
      try {
        offen = !localStorage.getItem("on_me_honey_b_cookie_consent");
      } catch {}
      if (offen) warten = setTimeout(bereit, 1000);
      else warten = setTimeout(anstossen, 1800);
    };
    const start = setTimeout(bereit, 2400);
    return stop;
    // nur beim ersten Aufbau der Bühne
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const waehle = useCallback(
    (ring: number, k: number) => {
      if (zieht.current?.bewegt) return; // Ziehen ist kein Klick
      setAktiv(ring);
      const ziel = vorneWinkel(ring, k);
      // kürzester Weg zum Ziel
      const d =
        ((((ziel - drehung.current[ring]) % ZWEI_PI) + 3 * Math.PI) % ZWEI_PI) -
        Math.PI;
      einrasten(ring, drehung.current[ring] + d);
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
    if (anim.current) cancelAnimationFrame(anim.current);
    zieht.current = { x: e.clientX, d: drehung.current[aktiv], bewegt: false };
  };
  const bewegen = (e: React.PointerEvent) => {
    const z = zieht.current;
    if (!z || aufScheibe.current) return;
    const dx = e.clientX - z.x;
    if (Math.abs(dx) > 4) z.bewegt = true;
    if (!z.bewegt) return;
    drehung.current[aktiv] = z.d + dx * 0.006;
    zeichne.current?.();
  };
  const hoch = () => {
    const z = zieht.current;
    if (z?.bewegt) einrasten(aktiv, drehung.current[aktiv]);
    // Klick-Sperre erst nach dem Klick-Ereignis lösen
    setTimeout(() => {
      zieht.current = null;
      aufScheibe.current = false;
    }, 0);
  };

  /** Kategorie wechseln (Pille, Tastatur ↑/↓) */
  const kategorie = (i: number) => {
    if (cryptex) {
      waehleScheibe(i);
      return;
    }
    setAktiv(i);
    // nächstes Produkt dieses Rings nach vorne holen
    einrasten(i, drehung.current[i]);
  };

  const ziel = produkt
    ? einzeln || cryptex
      ? {
          href: produkt.href,
          text: produkt.kaufbar ? T.jetztGestalten : T.ansehen,
        }
      : { href: `/categories/${ringe[aktiv].id}`, text: T.kategorieEntdecken }
    : null;

  const hilfeId = `galaxie-hilfe-${einzeln ? "e" : cryptex ? "c" : "g"}`;
  const produkteText = (z: number) =>
    `${z} ${z === 1 ? T.produkt : T.produkte}`;

  return (
    <section
      ref={sektion}
      className={`galaxie${einzeln ? " galaxie-einzeln" : ""}${cryptex ? " galaxie-cryptex" : ""}${fokus ? " galaxie-fokus" : ""}`}
      aria-roledescription={cryptex ? T.rolle.cryptex : T.rolle.galaxie}
      aria-label={titel}
      aria-describedby={`${hilfeId}`}
      style={
        cryptex
          ? ({
              "--akzent": akzentFuer(ringe[aktiv].slug),
            } as React.CSSProperties)
          : undefined
      }
      tabIndex={0}
      data-testid="produkt-galaxie"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return; // Knöpfe/Links behalten ihre Tasten
        if (e.key === "ArrowRight") {
          e.preventDefault();
          weiter(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          weiter(-1);
        } else if (!einzeln && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          e.preventDefault();
          const m = ringe.length;
          kategorie((aktiv + (e.key === "ArrowDown" ? 1 : m - 1)) % m);
        }
      }}
    >
      {/* Zone 1: Titel */}
      <header className={fokus ? "sr-only" : "galaxie-kopf"}>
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
        {cryptex && (
          <WabenCryptex
            ringe={ringe}
            aktiv={aktiv}
            onWaehle={waehleScheibe}
            onVorlauf={(i) => vorladen(ringe[i]?.produkte[vorne[i] ?? 0]?.sku)}
            angehalten={angehalten}
            label={T.kategorien}
            beschriftung={(r) => `${r.name}, ${produkteText(r.anzahl)}`}
          />
        )}
        <div
          className={`galaxie-buehne${angehalten ? " angehalten" : ""}`}
          onPointerDown={runter}
          onPointerMove={bewegen}
          onPointerUp={hoch}
          onPointerCancel={hoch}
          onPointerLeave={() => zieht.current && hoch()}
        >
          {stupst && (
            <div className="galaxie-anstupser" aria-hidden="true">
              <span className="galaxie-anstupser-pfeil">‹</span>
              {T.anstupser}
              <span className="galaxie-anstupser-pfeil">›</span>
            </div>
          )}
          <BuehnenSchutz
            ersatz={
              produkt ? (
                <FotoBuehne src={produkt.medaillon} name={produkt.name} />
              ) : null
            }
          >
            {ohneWebGL && produkt ? (
              <FotoBuehne src={produkt.medaillon} name={produkt.name} />
            ) : (
              <GalaxieSzene
                ringe={ringe}
                aktiv={aktiv}
                drehung={drehung}
                onZeichner={(f) => {
                  zeichne.current = f;
                }}
                angehalten={angehalten}
                einzeln={einzeln}
                maxProRing={maxProRing}
                sichtbar={sichtbar}
                reise={cryptex ? "cryptex" : `${aktiv}-${vorne[aktiv] ?? 0}`}
                buehneSku={produkt?.sku}
                fokus={fokus}
                onWaehle={waehle}
                cryptex={
                  cryptex
                    ? {
                        onScheibe: waehleScheibe,
                        istGezogen: () => !!zieht.current?.bewegt,
                        onScheibeRunter: () => {
                          aufScheibe.current = true;
                        },
                      }
                    : undefined
                }
              />
            )}
          </BuehnenSchutz>
        </div>
        {fokus && produkt && (
          <>
            <button
              type="button"
              className="galaxie-pfeil galaxie-pfeil-links"
              aria-label={T.vorheriges}
              // Firefox: über der 3D-Fläche landet das Loslassen auf dem Canvas, der Klick
              // erreicht den Knopf nie. Darum beim Drücken drehen; Tastatur bleibt bei onClick.
              onPointerDown={(e) => {
                if (e.pointerType !== "mouse" || e.button !== 0) return;
                e.preventDefault();
                mausPfeil.current = Date.now();
                weiter(-1);
              }}
              onClick={() => {
                // Maus wurde schon beim Drücken behandelt; Touch/Tastatur hier
                if (Date.now() - mausPfeil.current > 800) weiter(-1);
              }}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className="galaxie-pfeil galaxie-pfeil-rechts"
              aria-label={T.naechstes}
              // Firefox: über der 3D-Fläche landet das Loslassen auf dem Canvas, der Klick
              // erreicht den Knopf nie. Darum beim Drücken drehen; Tastatur bleibt bei onClick.
              onPointerDown={(e) => {
                if (e.pointerType !== "mouse" || e.button !== 0) return;
                e.preventDefault();
                mausPfeil.current = Date.now();
                weiter(1);
              }}
              onClick={() => {
                // Maus wurde schon beim Drücken behandelt; Touch/Tastatur hier
                if (Date.now() - mausPfeil.current > 800) weiter(1);
              }}
            >
              <span aria-hidden="true">›</span>
            </button>
          </>
        )}
      </div>

      {cryptex && produkt && (
        // Wabenpuls: das Netz leuchtet beim Einrasten von der Mitte her auf
        <div
          key={`puls-${produkt.sku}`}
          className="galaxie-wabenpuls"
          aria-hidden="true"
        />
      )}
      {fokus && (
        <div className="galaxie-fokus-fuss">
          {produkt && (
            <div
              key={`${aktiv}-${produkt.sku}`}
              className="galaxie-fokus-karte"
              data-testid="galaxie-karte"
            >
              <p className="galaxie-karte-name">{produkt.name}</p>
              <Link href={produkt.href} className="galaxie-knopf">
                <Walze>{produkt.kaufbar ? T.gestalten : T.ansehen}</Walze>
              </Link>
            </div>
          )}
          <button
            type="button"
            className="galaxie-pause"
            aria-pressed={angehalten}
            onClick={() => setAngehalten((a) => !a)}
          >
            {angehalten ? T.fortsetzen : T.anhalten}
          </button>
          <p id={hilfeId} className="sr-only">
            {T.hilfe}
          </p>
          <p className="sr-only" role="status">
            {produkt
              ? `${ringe[aktiv].name}, ${produkteText(ringe[aktiv].anzahl)}. ${T.vonN((vorne[aktiv] ?? 0) + 1, n)}: ${produkt.name}`
              : ""}
          </p>
        </div>
      )}

      {/* Zone 3: Produktkarte, Kategorien, Hinweis */}
      {!fokus && (
        <div className="galaxie-fuss">
          {produkt && ziel && (
            <div className="galaxie-zeile">
              <button
                type="button"
                className="galaxie-pfeil"
                aria-label={T.vorheriges}
                onClick={() => weiter(-1)}
              >
                <span aria-hidden="true">‹</span>
              </button>
              <div
                // neue Kategorie: Karte blendet ein, während die Scheibe sich entfaltet
                key={cryptex ? aktiv : undefined}
                className="galaxie-karte"
                data-testid="galaxie-karte"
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
                    {formatEuro(produkt.preis, sprache)}
                  </p>
                  <p className="galaxie-karte-pangv">
                    {T.endpreis} <Link href="/versand">{T.versandkosten}</Link>
                  </p>
                  <p className="galaxie-farben">
                    {produkt.farben.map((f) => (
                      <i
                        key={f}
                        className={`galaxie-farbe galaxie-farbe-${f}`}
                        aria-hidden="true"
                      />
                    ))}
                    {produkt.farben.map((f) => T.farben[f]).join(" · ")}
                    {!produkt.kaufbar && <em>{T.baldVerfuegbar}</em>}
                  </p>
                </div>
                <Link href={ziel.href} className="galaxie-knopf">
                  <Walze>{ziel.text}</Walze>
                </Link>
              </div>
              <button
                type="button"
                className="galaxie-pfeil"
                aria-label={T.naechstes}
                onClick={() => weiter(1)}
              >
                <span aria-hidden="true">›</span>
              </button>
            </div>
          )}

          <nav className="galaxie-kategorien" aria-label={T.kategorien}>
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
                  onClick={() => kategorie(i)}
                >
                  {r.name}
                  {cryptex && (
                    <span className="galaxie-pille-zahl"> · {r.anzahl}</span>
                  )}
                </button>
              ),
            )}
          </nav>

          <div className="galaxie-unten">
            <p className="galaxie-hinweis" aria-hidden="true">
              {cryptex ? T.hinweisCryptex : T.hinweis}
            </p>
            {!einzeln && (
              <button
                type="button"
                className="galaxie-pause"
                aria-pressed={angehalten}
                onClick={() => setAngehalten((a) => !a)}
              >
                {angehalten ? T.fortsetzen : T.anhalten}
              </button>
            )}
          </div>
          <p id={hilfeId} className="sr-only">
            {einzeln ? T.hilfeEinzeln : T.hilfe}
          </p>
          <p className="sr-only" role="status">
            {produkt
              ? `${einzeln ? "" : `${ringe[aktiv].name}, ${produkteText(ringe[aktiv].anzahl)}. `}${T.vonN((vorne[aktiv] ?? 0) + 1, n)}: ${produkt.name}, ${formatEuro(produkt.preis, sprache)}`
              : ""}
          </p>
        </div>
      )}
    </section>
  );
}
