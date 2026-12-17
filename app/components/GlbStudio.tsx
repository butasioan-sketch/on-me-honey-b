"use client";

import React, {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { PRINT_SPEC, formatSizeMm, getNoPrintNote } from "@/lib/print-spec";
import { defaultPrintTransform } from "@/lib/print-position";
import { useLocale } from "@/app/components/LocaleProvider";
import type { DesignLayer, DesignState } from "@/lib/design-types";
import { ANPROBE, anprobeSku, type Figur } from "@/lib/anprobe";

/**
 * Produktansicht nur mit dem 3D-Modell (GLB) und dem Upload-Bereich (Jonny 21.11.2026).
 * Keine Produktfotos mehr. Motive liegen als Decal direkt auf dem Modell.
 */

const Shirt3D = dynamic(() => import("./Shirt3D"), {
  ssr: false,
  loading: () => (
    <div
      className="glb-studio-skeleton"
      role="status"
      aria-label="3D-Modell lädt"
    />
  ),
});

const TXT = {
  de: {
    front: "Vorderseite",
    back: "Rückseite",
    rotate: "360° drehen",
    anprobe: "Anprobe",
    ohne: "Nur Produkt",
    figuren: {
      frau: "Frau",
      mann: "Mann",
      junge: "Junge",
      maedchen: "Mädchen",
    },
    stop: "Drehen stoppen",
    gross: "Vollbild",
    klein: "Vollbild beenden",
    drop: "Bild hierher ziehen oder tippen",
    dropKurz: "Dein Bild aufs Produkt",
    dropMehr: "Noch ein Bild",
    wurf: "Überrasch mich",
    mitte: "Mitte",
    dropSub: "JPG, PNG oder WebP · beste Qualität ab {px} px",
    layer: "Bild {n}",
    size: "Größe",
    left: "Links",
    right: "Rechts",
    up: "Hoch",
    down: "Runter",
    horizontal: "Position waagrecht",
    vertical: "Position senkrecht",
    center: "Zentrieren",
    ziehen:
      "Tipp: Motiv direkt auf dem Produkt mit Finger oder Maus verschieben.",
    remove: "Entfernen",
    limit: "Maximal {n} Bilder pro Seite.",
    lowRes:
      "Auflösung niedrig ({w}×{h} px). Für scharfen Druck mindestens {px} px.",
    notImage:
      "Bitte eine Bilddatei wählen (JPG, PNG oder WebP). iPhone-Fotos (HEIC) bitte vorher als JPG speichern.",
    tooBig: "Die Datei ist größer als 25 MB. Bitte ein kleineres Bild wählen.",
    viewerError:
      "3D-Modell konnte nicht geladen werden. Bitte Seite neu laden.",
    printArea: "Druckfläche {size}",
    previewOnly: "Nur Vorschau: Dieser Artikel ist noch nicht bestellbar.",
  },
  ro: {
    front: "Față",
    back: "Spate",
    rotate: "Rotire 360°",
    anprobe: "Probă",
    ohne: "Doar produsul",
    figuren: {
      frau: "Femeie",
      mann: "Bărbat",
      junge: "Băiat",
      maedchen: "Fată",
    },
    stop: "Oprește rotirea",
    gross: "Ecran complet",
    klein: "Ieșire ecran complet",
    drop: "Trage imaginea aici sau atinge",
    dropKurz: "Imaginea ta pe produs",
    dropMehr: "Încă o imagine",
    wurf: "Surprinde-mă",
    mitte: "Centru",
    dropSub: "JPG, PNG sau WebP · calitate optimă de la {px} px",
    layer: "Imagine {n}",
    size: "Mărime",
    left: "Stânga",
    right: "Dreapta",
    up: "Sus",
    down: "Jos",
    horizontal: "Poziție orizontală",
    vertical: "Poziție verticală",
    center: "Centrare",
    ziehen: "Sfat: mută motivul direct pe produs cu degetul sau mouse-ul.",
    remove: "Elimină",
    limit: "Maximum {n} imagini pe față.",
    lowRes:
      "Rezoluție mică ({w}×{h} px). Pentru imprimare clară minimum {px} px.",
    notImage:
      "Te rugăm să alegi o imagine (JPG, PNG sau WebP). Pozele HEIC de pe iPhone salvează-le întâi ca JPG.",
    tooBig: "Fișierul depășește 25 MB. Alege o imagine mai mică.",
    viewerError: "Modelul 3D nu a putut fi încărcat. Reîncarcă pagina.",
    printArea: "Zonă de imprimare {size}",
    previewOnly:
      "Doar previzualizare: acest articol nu poate fi comandat încă.",
  },
  en: {
    front: "Front",
    back: "Back",
    rotate: "Rotate 360°",
    anprobe: "Try-on",
    ohne: "Product only",
    figuren: { frau: "Woman", mann: "Man", junge: "Boy", maedchen: "Girl" },
    stop: "Stop rotation",
    gross: "Full screen",
    klein: "Exit full screen",
    drop: "Drop an image here or tap",
    dropKurz: "Your image on it",
    dropMehr: "Add another image",
    wurf: "Surprise me",
    mitte: "Center",
    dropSub: "JPG, PNG or WebP · best quality from {px} px",
    layer: "Image {n}",
    size: "Size",
    left: "Left",
    right: "Right",
    up: "Up",
    down: "Down",
    horizontal: "Horizontal position",
    vertical: "Vertical position",
    center: "Center",
    ziehen:
      "Tip: drag the design directly on the product with your finger or mouse.",
    remove: "Remove",
    limit: "Maximum {n} images per side.",
    lowRes:
      "Low resolution ({w}×{h} px). For a sharp print use at least {px} px.",
    notImage:
      "Please choose an image file (JPG, PNG or WebP). Save iPhone photos (HEIC) as JPG first.",
    tooBig: "The file is larger than 25 MB. Please choose a smaller image.",
    viewerError: "The 3D model could not be loaded. Please reload the page.",
    printArea: "Print area {size}",
    previewOnly: "Preview only: this item cannot be ordered yet.",
  },
} as const;

const MAX_LAYERS_PER_SIDE = 6;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_EDGE_PX = 3000;
/** Kurzer Tick auf dem Handy (Android); still, wo es nicht geht oder Bewegung reduziert ist */
function tick(muster: number | number[]): void {
  if (typeof navigator === "undefined" || !navigator.vibrate) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(muster);
  } catch {
    /* manche Browser verweigern ohne Geste */
  }
}

const genId = () => `L-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

class ViewerBoundary extends Component<
  { children: ReactNode; message: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="status" className="glb-studio-error">
        {this.props.message}
      </p>
    ) : (
      this.props.children
    );
  }
}

interface GlbStudioProps {
  /** Druckprofil: Shop-ID ("1", "2") oder "preview" für nicht bestellbare Katalogartikel */
  profileId: string;
  /** Direkter GLB-Pfad; leer = Modell der Shop-ID */
  modelPath?: string;
  /** SKU des Artikels (für die Schaufensterpuppen-Anprobe, lib/anprobe.ts) */
  sku?: string;
  productName: string;
  previewOnly?: boolean;
  /** Rohlingfarbe als Hex (Schwarz/Weiß), Standard Weiß. */
  garmentColor?: string;
  onDesignChange?: (data: DesignState) => void;
}

export default function GlbStudio({
  profileId,
  modelPath,
  sku,
  productName,
  previewOnly,
  garmentColor,
  onDesignChange,
}: GlbStudioProps) {
  const { locale } = useLocale();
  const tx =
    TXT[
      (locale as keyof typeof TXT) in TXT ? (locale as keyof typeof TXT) : "de"
    ];
  const [side, setSide] = useState<"front" | "back">("front");
  // Schaufensterpuppen-Anprobe: nur für Artikel mit vorbereiteten Figuren
  const anprobeArtikel = anprobeSku(sku ?? profileId);
  const figuren: Figur[] = anprobeArtikel ? ANPROBE[anprobeArtikel] : [];
  const [figur, setFigur] = useState<Figur | null>(null);
  const [spinning, setSpinning] = useState(false);
  // Vollbild (Jonny 14.12.2026): Modell UND Menü zusammen, wie die Cryptex-Bühne der Startseite
  const [vollbild, setVollbild] = useState(false);
  // iPhone-Safari kennt kein Element-Vollbild: dort keinen wirkungslosen Knopf zeigen
  const [kannVoll] = useState(
    () => typeof document !== "undefined" && !!document.fullscreenEnabled,
  );
  useEffect(() => {
    const f = () => setVollbild(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const umschaltenVollbild = (el: HTMLElement) => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void (el.closest(".glb-product") ?? el)
        .requestFullscreen?.()
        ?.catch(() => {});
  };
  const [frontLayers, setFrontLayers] = useState<DesignLayer[]>([]);
  const [backLayers, setBackLayers] = useState<DesignLayer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // zuletzt hochgeladene Ebene landet mit Effekt; Zähler = Motive wirklich auf dem Modell
  const [landeId, setLandeId] = useState<string | null>(null);
  const [aufModell, setAufModell] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  // Spielplatz (Jonny 16.12.2026): Gestalten soll Spaß machen, nicht wie eine Aufgabe wirken.
  // Zwei Finger skalieren das gewählte Motiv, in der Mitte rastet es spürbar ein.
  const viewerRef = useRef<HTMLDivElement>(null);
  const eingerastet = useRef(false);
  const auswahlRef = useRef<{ id: string; scale: number } | null>(null);

  useEffect(() => {
    onDesignChange?.({ frontLayers, backLayers });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frontLayers, backLayers]);

  const layers = side === "front" ? frontLayers : backLayers;
  const setLayers = side === "front" ? setFrontLayers : setBackLayers;
  const selected = layers.find((l) => l.id === selectedId) ?? null;
  const atLimit = layers.length >= MAX_LAYERS_PER_SIDE;

  const switchSide = (s: "front" | "back") => {
    setSide(s);
    setSpinning(false);
    const next = s === "front" ? frontLayers : backLayers;
    setSelectedId(next.length ? next[next.length - 1].id : null);
  };

  const addFile = (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setHint(tx.notImage);
      return;
    }
    if (atLimit) {
      setHint(tx.limit.replace("{n}", String(MAX_LAYERS_PER_SIDE)));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setHint(tx.tooBig);
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new window.Image();
    probe.onload = () => {
      const w = probe.naturalWidth,
        h = probe.naturalHeight;
      // Große Handyfotos auf max. 3000 px verkleinern: spart Speicher (Textur) und Upload-Größe,
      // 3000 px reichen für A4 bei rund 250 dpi.
      const scale = Math.min(1, MAX_EDGE_PX / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) {
        setHint(tx.notImage);
        return;
      }
      ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
      const src =
        file.type === "image/jpeg"
          ? canvas.toDataURL("image/jpeg", 0.92)
          : canvas.toDataURL("image/png");
      setHint(
        Math.min(w, h) < PRINT_SPEC.minUploadPx
          ? tx.lowRes
              .replace("{w}", String(w))
              .replace("{h}", String(h))
              .replace("{px}", String(PRINT_SPEC.minUploadPx))
          : "",
      );
      const layer: DesignLayer = {
        id: genId(),
        kind: "image",
        src,
        transform: defaultPrintTransform(),
      };
      setLayers((prev) => [...prev, layer]);
      setLandeId(layer.id);
      // spürbares „Aufsetzen“, wenn das Motiv landet (Ende des Anflugs ~0,7 s)
      window.setTimeout(() => tick([10, 40, 18]), 700);
      setSelectedId(layer.id);
      setSpinning(false);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setHint(tx.notImage);
    };
    probe.src = url;
  };

  const update = (id: string, patch: Partial<DesignLayer["transform"]>) => {
    const limit = PRINT_SPEC.maxOffsetPercent;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const t = { ...l.transform, ...patch };
        t.x = Math.max(-limit, Math.min(limit, t.x));
        t.y = Math.max(-limit, Math.min(limit, t.y));
        t.scale = Math.max(
          PRINT_SPEC.scaleMin,
          Math.min(PRINT_SPEC.scaleMax, t.scale),
        );
        return { ...l, transform: t };
      }),
    );
  };

  const remove = (id: string) => {
    const next = layers.filter((l) => l.id !== id);
    setLayers(next);
    if (selectedId === id)
      setSelectedId(next.length ? next[next.length - 1].id : null);
  };

  // Würfel: probiert eine spielerische, aber druckbare Größe und Lage
  const wuerfeln = () => {
    if (!selected) return;
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    // Brustbereich: nicht bis an Seitennaht oder Saum
    const lim = PRINT_SPEC.maxOffsetPercent * 0.35;
    update(selected.id, {
      scale: r(PRINT_SPEC.scaleMin + 0.1, PRINT_SPEC.scaleMax * 0.9),
      x: Math.round(r(-lim, lim)),
      y: Math.round(r(-lim, lim)),
    });
    setLandeId(null);
    tick(12);
  };

  // Zwei-Finger-Skalieren direkt auf dem Modell (Capture-Phase: vor den Orbit-Steuerungen)
  useEffect(() => {
    auswahlRef.current = selected
      ? { id: selected.id, scale: selected.transform.scale }
      : null;
  }, [selected]);
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const finger = new Map<number, { x: number; y: number }>();
    let start: { d: number; scale: number; id: string } | null = null;
    const abstand = () => {
      const [a, b] = [...finger.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const runter = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const sel = auswahlRef.current;
      if (finger.size === 2 && sel) {
        start = { d: abstand(), scale: sel.scale, id: sel.id };
        e.stopPropagation();
      }
    };
    const bewegen = (e: PointerEvent) => {
      if (!finger.has(e.pointerId)) return;
      finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (start && finger.size === 2) {
        e.stopPropagation();
        const f = abstand() / Math.max(1, start.d);
        update(start.id, { scale: start.scale * f });
      }
    };
    const hoch = (e: PointerEvent) => {
      finger.delete(e.pointerId);
      if (finger.size < 2) start = null;
    };
    el.addEventListener("pointerdown", runter, true);
    el.addEventListener("pointermove", bewegen, true);
    el.addEventListener("pointerup", hoch, true);
    el.addEventListener("pointercancel", hoch, true);
    return () => {
      el.removeEventListener("pointerdown", runter, true);
      el.removeEventListener("pointermove", bewegen, true);
      el.removeEventListener("pointerup", hoch, true);
      el.removeEventListener("pointercancel", hoch, true);
    };
    // update ist stabil genug (setzt nur State über setLayers der aktuellen Seite)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side]);

  const toPrint = (ls: DesignLayer[]) =>
    ls.map((l) => ({
      id: l.id,
      src: l.src,
      x: l.transform.x,
      y: l.transform.y,
      scale: l.transform.scale,
    }));
  const frontPrint = useMemo(() => toPrint(frontLayers), [frontLayers]);
  const backPrint = useMemo(() => toPrint(backLayers), [backLayers]);

  return (
    <section className="glb-studio" aria-label={productName}>
      <div
        ref={viewerRef}
        className={`glb-studio-viewer${dragOver ? " is-dragover" : ""}`}
        data-testid="glb-viewer"
        data-print-count={aufModell}
        data-print-ready={
          aufModell > 0 && aufModell === frontLayers.length + backLayers.length
            ? "1"
            : undefined
        }
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFile(e.dataTransfer.files?.[0]);
        }}
      >
        <div className="glb-studio-tabs" role="group">
          {(["front", "back"] as const).map((s) => {
            const count = (s === "front" ? frontLayers : backLayers).length;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={side === s && !spinning}
                className={`plt-tab${side === s && !spinning ? " plt-tab-active" : ""}`}
                onClick={() => switchSide(s)}
              >
                {s === "front" ? tx.front : tx.back}
                {count > 0 && (
                  <span className="glb-studio-dot" aria-label={`${count}`} />
                )}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={spinning}
            className={`plt-tab${spinning ? " plt-tab-active" : ""}`}
            onClick={() => setSpinning((v) => !v)}
          >
            {spinning ? tx.stop : tx.rotate}
          </button>
          {kannVoll && (
            <button
              type="button"
              aria-pressed={vollbild}
              className={`plt-tab glb-studio-gross${vollbild ? " plt-tab-active" : ""}`}
              onClick={(e) => umschaltenVollbild(e.currentTarget)}
            >
              {vollbild ? tx.klein : tx.gross}
            </button>
          )}
        </div>
        {figuren.length > 0 && (
          <div
            className="glb-studio-tabs glb-studio-anprobe"
            role="group"
            aria-label={tx.anprobe}
          >
            <span className="glb-studio-anprobe-titel">{tx.anprobe}</span>
            {[null, ...figuren].map((f) => (
              <button
                key={f ?? "ohne"}
                type="button"
                aria-pressed={figur === f}
                className={`plt-tab${figur === f ? " plt-tab-active" : ""}`}
                onClick={() => setFigur(f)}
              >
                {f ? tx.figuren[f] : tx.ohne}
              </button>
            ))}
          </div>
        )}
        <ViewerBoundary message={tx.viewerError}>
          <Shirt3D
            anprobe={
              figur && anprobeArtikel ? { sku: anprobeArtikel, figur } : null
            }
            productId={profileId}
            modelPath={modelPath}
            shirtColor={garmentColor}
            facing={side}
            autoRotate={spinning}
            frontPrint={frontPrint}
            backPrint={backPrint}
            landeId={landeId}
            onPrintCount={setAufModell}
            onPrintMove={(id, pos) => {
              setSelectedId(id);
              // Mitte rastet ein (±4 %), mit kurzem Tick auf dem Handy
              const mitte = Math.abs(pos.x) <= 4;
              if (mitte && !eingerastet.current) tick(8);
              eingerastet.current = mitte;
              update(id, mitte ? { ...pos, x: 0 } : pos);
            }}
          />
        </ViewerBoundary>
        {/* Waben-Knopf direkt am Produkt (vorher unter dem Bildrand, vom Chat verdeckt) */}
        <button
          type="button"
          className={`glb-studio-drop glb-wabe${layers.length ? " is-klein" : ""}${dragOver ? " is-dragover" : ""}`}
          aria-label={`${tx.drop} — ${side === "front" ? tx.front : tx.back}`}
          onClick={() => fileRef.current?.click()}
          disabled={atLimit}
        >
          <span className="glb-wabe-plus" aria-hidden="true">
            +
          </span>
          <span className="glb-wabe-text">
            {layers.length ? tx.dropMehr : tx.dropKurz}
          </span>
          {!layers.length && (
            <span className="glb-studio-drop-sub">
              {tx.dropSub.replace("{px}", String(PRINT_SPEC.minUploadPx))}
            </span>
          )}
        </button>
        {selected && !spinning && (
          <div className="glb-spiel" role="group">
            <button type="button" onClick={wuerfeln} aria-label={tx.wurf}>
              <span aria-hidden="true">🎲</span>
              <span className="glb-spiel-text">{tx.wurf}</span>
            </button>
            <button
              type="button"
              aria-label={tx.mitte}
              onClick={() => {
                update(selected.id, { x: 0, y: 0 });
                tick(8);
              }}
            >
              <span aria-hidden="true">◎</span>
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          addFile(e.target.files?.[0]);
          e.target.value = "";
        }}
        style={{ display: "none" }}
        aria-hidden="true"
        tabIndex={-1}
        data-testid="glb-upload-input"
      />
      {hint && (
        <p role="alert" className="glb-studio-hint">
          {hint}
        </p>
      )}
      {previewOnly && <p className="glb-studio-note">{tx.previewOnly}</p>}

      {layers.length > 0 && (
        <ul className="glb-studio-layers">
          {layers.map((l, i) => (
            <li key={l.id} className={l.id === selectedId ? "is-selected" : ""}>
              <button
                type="button"
                aria-pressed={l.id === selectedId}
                onClick={() => setSelectedId(l.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- Kundenmotiv als data-URL */}
                <img src={l.src} alt="" width={28} height={28} />
                {tx.layer.replace("{n}", String(i + 1))}
              </button>
              <button
                type="button"
                className="glb-studio-x"
                aria-label={`${tx.remove}: ${tx.layer.replace("{n}", String(i + 1))}`}
                onClick={() => remove(l.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="glb-studio-controls">
          {!spinning && <p className="glb-studio-note">{tx.ziehen}</p>}
          <label htmlFor="glb-scale">
            {tx.size}{" "}
            <span>{Math.round(selected.transform.scale * 100)} %</span>
          </label>
          <input
            id="glb-scale"
            type="range"
            min={PRINT_SPEC.scaleMin}
            max={PRINT_SPEC.scaleMax}
            step={0.05}
            value={selected.transform.scale}
            onChange={(e) =>
              update(selected.id, { scale: Number(e.target.value) })
            }
          />
          <label htmlFor="glb-x">{tx.horizontal}</label>
          <input
            id="glb-x"
            type="range"
            min={-PRINT_SPEC.maxOffsetPercent}
            max={PRINT_SPEC.maxOffsetPercent}
            step={1}
            value={selected.transform.x}
            onChange={(e) => update(selected.id, { x: Number(e.target.value) })}
          />
          <label htmlFor="glb-y">{tx.vertical}</label>
          <input
            id="glb-y"
            type="range"
            min={-PRINT_SPEC.maxOffsetPercent}
            max={PRINT_SPEC.maxOffsetPercent}
            step={1}
            value={-selected.transform.y}
            aria-valuetext={`${Math.round(-selected.transform.y)}`}
            onChange={(e) =>
              update(selected.id, { y: -Number(e.target.value) })
            }
          />
          <div className="glb-studio-row">
            <button
              type="button"
              className="plt-btn-secondary"
              onClick={() => update(selected.id, { x: 0, y: 0 })}
            >
              {tx.center}
            </button>
            <button
              type="button"
              className="plt-btn-secondary glb-studio-remove"
              onClick={() => remove(selected.id)}
            >
              {tx.remove}
            </button>
          </div>
          {!previewOnly && (
            <p className="glb-studio-note">
              {tx.printArea.replace("{size}", formatSizeMm())} ·{" "}
              {getNoPrintNote(profileId)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
