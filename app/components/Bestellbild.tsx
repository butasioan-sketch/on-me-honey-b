"use client";

// Bestellbild nach erfolgreicher Zahlung: Vorder-/Rückansicht je Position,
// Produktname, Größe/Menge, Bestellnummer, Datum. Keine Preise.
// „Bestellbild speichern“ zeichnet das Bild im Browser per Canvas als PNG.

import { useEffect, useState } from "react";
import type { Bestellbild as BestellbildDaten } from "@/lib/bestellbild";

const GOLD = "#d4af37";
const GOLD_HELL = "#f3d27a";

const TXT: Record<
  string,
  {
    title: string;
    subtitle: string;
    orderNo: string;
    date: string;
    front: string;
    back: string;
    size: string;
    qty: string;
    missing: string;
    save: string;
    saving: string;
    close: string;
    loading: string;
    unavailable: string;
    shareTitle: string;
  }
> = {
  de: {
    title: "Dein Bestellbild",
    subtitle: "So sieht deine Bestellung aus – in Maßanfertigung für dich.",
    orderNo: "Bestellnummer",
    date: "Datum",
    front: "Vorne",
    back: "Hinten",
    size: "Größe",
    qty: "Menge",
    missing: "Ansicht nicht mehr gespeichert",
    save: "Bestellbild speichern",
    saving: "Wird erstellt …",
    close: "Schließen",
    loading: "Bestellbild wird geladen …",
    unavailable:
      "Das Bestellbild ist gerade nicht verfügbar. Deine Bestellung ist trotzdem gespeichert.",
    shareTitle: "Mein ON ME HONEY B Bestellbild",
  },
  en: {
    title: "Your order picture",
    subtitle:
      "This is what your order looks like – made to order, just for you.",
    orderNo: "Order number",
    date: "Date",
    front: "Front",
    back: "Back",
    size: "Size",
    qty: "Qty",
    missing: "View no longer stored",
    save: "Save order picture",
    saving: "Creating …",
    close: "Close",
    loading: "Loading order picture …",
    unavailable:
      "The order picture is not available right now. Your order is saved anyway.",
    shareTitle: "My ON ME HONEY B order picture",
  },
  ro: {
    title: "Imaginea comenzii tale",
    subtitle:
      "Așa arată comanda ta – realizată la comandă, special pentru tine.",
    orderNo: "Număr comandă",
    date: "Data",
    front: "Față",
    back: "Spate",
    size: "Mărime",
    qty: "Cantitate",
    missing: "Imagine indisponibilă",
    save: "Salvează imaginea comenzii",
    saving: "Se creează …",
    close: "Închide",
    loading: "Se încarcă imaginea comenzii …",
    unavailable:
      "Imaginea comenzii nu este disponibilă acum. Comanda ta este totuși salvată.",
    shareTitle: "Imaginea comenzii mele ON ME HONEY B",
  },
};

const DATUM_LOCALE: Record<string, string> = {
  de: "de-DE",
  en: "en-GB",
  ro: "ro-RO",
};

export function formatiereDatum(iso: string, locale: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(DATUM_LOCALE[locale] || "de-DE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

/** Dezentes Wabenmuster als SVG-Hintergrund (CSS) */
const WABEN_CSS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='97' viewBox='0 0 56 97'%3E%3Cpath d='M28 0 56 16v32L28 64 0 48V16zM28 64v33' fill='none' stroke='%23d4af37' stroke-opacity='0.08' stroke-width='1'/%3E%3C/svg%3E")`;

function Ansicht({
  src,
  label,
  missing,
}: {
  src: string | null;
  label: string;
  missing: string;
}) {
  return (
    <figure
      style={{ margin: 0, flex: "1 1 0", minWidth: 0, textAlign: "center" }}
    >
      <figcaption
        style={{
          color: GOLD_HELL,
          fontSize: "0.68rem",
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          marginBottom: "0.35rem",
          fontWeight: 700,
        }}
      >
        {label}
      </figcaption>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Data-URL aus der Bestellung, kein optimierbares Asset
        <img
          src={src}
          alt={label}
          data-testid="bestellbild-ansicht"
          style={{
            width: "100%",
            aspectRatio: "3 / 4",
            objectFit: "contain",
            borderRadius: 12,
            border: "1px solid rgba(212,175,55,0.25)",
            background: "#151515",
          }}
        />
      ) : (
        <div
          data-testid="bestellbild-ersatz"
          role="img"
          aria-label={`${label}: ${missing}`}
          style={{
            width: "100%",
            aspectRatio: "3 / 4",
            borderRadius: 12,
            border: "1px dashed rgba(212,175,55,0.35)",
            background: `${WABEN_CSS}, #121212`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0.75rem",
            color: "#9a8a5a",
            fontSize: "0.75rem",
            lineHeight: 1.4,
          }}
        >
          {missing}
        </div>
      )}
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Canvas-Export

function ladeBild(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function zeichneWaben(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = 28;
  const dx = r * Math.sqrt(3);
  const dy = r * 1.5;
  ctx.save();
  ctx.strokeStyle = "rgba(212,175,55,0.07)";
  ctx.lineWidth = 1;
  for (let row = 0, y = 0; y < h + r; row++, y += dy) {
    for (let x = row % 2 ? dx / 2 : 0; x < w + dx; x += dx) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const px = x + r * Math.cos(a);
        const py = y + r * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function rundRechteck(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function erzeugeBestellbildPng(
  daten: BestellbildDaten,
  locale: string,
): Promise<Blob | null> {
  const t = TXT[locale] || TXT.de;
  const W = 1080;
  const PAD = 64;
  const BILD_W = (W - PAD * 2 - 32) / 2;
  const BILD_H = Math.round(BILD_W * (4 / 3));
  const KOPF = 250;
  const POS_H = BILD_H + 150;
  const FUSS = 170;
  const H = KOPF + daten.items.length * POS_H + FUSS;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Hintergrund dunkel + Waben dezent
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#141210");
  bg.addColorStop(1, "#0a0a0a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  zeichneWaben(ctx, W, H);

  const schrift = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Marke oben
  const gold = ctx.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
  gold.addColorStop(0, GOLD);
  gold.addColorStop(0.5, GOLD_HELL);
  gold.addColorStop(1, GOLD);
  ctx.fillStyle = gold;
  ctx.font = `900 64px ${schrift}`;
  ctx.fillText("ON ME HONEY B", W / 2, 120);
  ctx.fillStyle = "#cfc6a8";
  ctx.font = `500 30px ${schrift}`;
  ctx.fillText(t.title, W / 2, 175);
  ctx.strokeStyle = "rgba(212,175,55,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 120, 210);
  ctx.lineTo(W / 2 + 120, 210);
  ctx.stroke();

  const bilder = await Promise.all(
    daten.items
      .flatMap((i) => [i.front, i.back])
      .map((s) => (s ? ladeBild(s) : null)),
  );

  daten.items.forEach((item, n) => {
    const y0 = KOPF + n * POS_H;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 36px ${schrift}`;
    ctx.fillText(item.name, PAD, y0 + 40, W - PAD * 2);
    ctx.fillStyle = "#a8a08a";
    ctx.font = `500 26px ${schrift}`;
    ctx.fillText(
      `${item.size ? `${t.size} ${item.size} · ` : ""}${t.qty} ${item.quantity}`,
      PAD,
      y0 + 80,
    );
    [t.front, t.back].forEach((label, k) => {
      const x = PAD + k * (BILD_W + 32);
      const y = y0 + 110;
      ctx.save();
      rundRechteck(ctx, x, y, BILD_W, BILD_H, 18);
      ctx.fillStyle = "#151515";
      ctx.fill();
      ctx.clip();
      const img = bilder[n * 2 + k];
      if (img) {
        const s = Math.min(BILD_W / img.width, BILD_H / img.height);
        const w = img.width * s;
        const h = img.height * s;
        ctx.drawImage(img, x + (BILD_W - w) / 2, y + (BILD_H - h) / 2, w, h);
      } else {
        zeichneWaben(ctx, x + BILD_W, y + BILD_H);
        ctx.fillStyle = "#9a8a5a";
        ctx.textAlign = "center";
        ctx.font = `500 24px ${schrift}`;
        ctx.fillText(t.missing, x + BILD_W / 2, y + BILD_H / 2, BILD_W - 40);
      }
      ctx.restore();
      ctx.save();
      rundRechteck(ctx, x, y, BILD_W, BILD_H, 18);
      ctx.strokeStyle = "rgba(212,175,55,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "rgba(10,10,10,0.75)";
      rundRechteck(ctx, x + 14, y + 14, 130, 40, 10);
      ctx.fill();
      ctx.fillStyle = GOLD_HELL;
      ctx.textAlign = "center";
      ctx.font = `700 20px ${schrift}`;
      ctx.fillText(label.toUpperCase(), x + 14 + 65, y + 41);
      ctx.restore();
    });
  });

  // Fuß: Bestellnummer + Datum
  const yF = KOPF + daten.items.length * POS_H + 30;
  ctx.save();
  rundRechteck(ctx, PAD, yF, W - PAD * 2, 110, 18);
  ctx.fillStyle = "rgba(20,20,20,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(212,175,55,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = "left";
  ctx.fillStyle = "#8f8a7a";
  ctx.font = `600 20px ${schrift}`;
  ctx.fillText(t.orderNo.toUpperCase(), PAD + 32, yF + 42);
  ctx.fillStyle = GOLD_HELL;
  ctx.font = `700 30px ui-monospace, Menlo, monospace`;
  ctx.fillText(daten.orderId, PAD + 32, yF + 82, W - PAD * 2 - 300);
  ctx.textAlign = "right";
  ctx.fillStyle = "#8f8a7a";
  ctx.font = `600 20px ${schrift}`;
  ctx.fillText(t.date.toUpperCase(), W - PAD - 32, yF + 42);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 28px ${schrift}`;
  ctx.fillText(formatiereDatum(daten.createdAt, locale), W - PAD - 32, yF + 82);

  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
}

async function speichereOderTeile(
  blob: Blob,
  dateiname: string,
  titel: string,
) {
  const datei = new File([blob], dateiname, { type: "image/png" });
  // Handy: Teilen-Menü mit Datei (z. B. „In Fotos sichern“), sonst klassischer Download
  const mobil =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  if (
    mobil &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [datei] })
  ) {
    try {
      await navigator.share({ files: [datei], title: titel });
      return;
    } catch (e) {
      // Abbruch durch den Kunden: nichts weiter tun
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------------------------------------------------------------------------

export default function Bestellbild({
  sessionId,
  locale,
  onClose,
}: {
  sessionId: string;
  locale: string;
  onClose: () => void;
}) {
  const t = TXT[locale] || TXT.de;
  const [daten, setDaten] = useState<BestellbildDaten | null>(null);
  const [fehler, setFehler] = useState(false);
  const [speichert, setSpeichert] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ session_id: sessionId });
    fetch(`/api/payments/bestellbild?${query}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: BestellbildDaten | null) => {
        if (controller.signal.aborted) return;
        if (d && typeof d.orderId === "string" && Array.isArray(d.items))
          setDaten(d);
        else setFehler(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFehler(true);
      });
    return () => controller.abort();
  }, [sessionId]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const speichern = async () => {
    if (!daten || speichert) return;
    setSpeichert(true);
    try {
      const blob = await erzeugeBestellbildPng(daten, locale);
      if (blob) {
        const name = `bestellbild-${daten.orderId.replace(/[^A-Za-z0-9-]/g, "")}.png`;
        await speichereOderTeile(blob, name, t.shareTitle);
      }
    } finally {
      setSpeichert(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 999,
        background: "rgba(0,0,0,0.72)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        overflowY: "auto",
        padding: "6.5rem 1rem 2rem",
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="bestellbild-titel"
        data-testid="bestellbild"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          width: "min(560px, 100%)",
          borderRadius: 22,
          border: "1px solid rgba(212,175,55,0.35)",
          background: `${WABEN_CSS}, linear-gradient(180deg, #16130d 0%, #0b0b0b 100%)`,
          boxShadow:
            "0 24px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(243,210,122,0.06) inset",
          color: "#fff",
          padding: "1.75rem 1.5rem 1.5rem",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            width: 36,
            height: 36,
            borderRadius: 999,
            border: "1px solid rgba(212,175,55,0.3)",
            background: "rgba(0,0,0,0.4)",
            color: GOLD_HELL,
            fontSize: "1.1rem",
            cursor: "pointer",
          }}
        >
          ×
        </button>
        <p
          style={{
            margin: 0,
            fontSize: "0.72rem",
            letterSpacing: "0.28em",
            fontWeight: 800,
            color: GOLD,
          }}
        >
          ON ME HONEY B
        </p>
        <h2
          id="bestellbild-titel"
          style={{
            margin: "0.4rem 0 0.25rem",
            fontSize: "1.5rem",
            fontWeight: 900,
            letterSpacing: "-0.02em",
            background: `linear-gradient(90deg, ${GOLD}, ${GOLD_HELL})`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {t.title}
        </h2>
        <p
          style={{
            margin: "0 0 1.25rem",
            color: "#a8a08a",
            fontSize: "0.88rem",
          }}
        >
          {t.subtitle}
        </p>

        {!daten && !fehler && (
          <p role="status" style={{ color: "#a8a08a", fontSize: "0.85rem" }}>
            {t.loading}
          </p>
        )}
        {fehler && (
          <p role="status" style={{ color: "#cfc6a8", fontSize: "0.85rem" }}>
            {t.unavailable}
          </p>
        )}

        {daten && (
          <>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1.25rem",
              }}
            >
              {daten.items.map((item, n) => (
                <article
                  key={n}
                  data-testid="bestellbild-position"
                  style={{
                    borderRadius: 16,
                    border: "1px solid rgba(212,175,55,0.18)",
                    background: "rgba(10,10,10,0.6)",
                    padding: "0.9rem",
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 800 }}>
                    {item.name}
                  </h3>
                  <p
                    style={{
                      margin: "0.2rem 0 0.75rem",
                      color: "#a8a08a",
                      fontSize: "0.8rem",
                    }}
                  >
                    {item.size ? `${t.size} ${item.size} · ` : ""}
                    {t.qty} {item.quantity}
                  </p>
                  <div style={{ display: "flex", gap: "0.75rem" }}>
                    <Ansicht
                      src={item.front}
                      label={t.front}
                      missing={t.missing}
                    />
                    <Ansicht
                      src={item.back}
                      label={t.back}
                      missing={t.missing}
                    />
                  </div>
                </article>
              ))}
            </div>

            <dl
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "1rem",
                margin: "1.25rem 0",
                padding: "0.85rem 1rem",
                borderRadius: 14,
                border: "1px solid rgba(212,175,55,0.25)",
                background: "rgba(0,0,0,0.45)",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <dt
                  style={{
                    fontSize: "0.65rem",
                    letterSpacing: "0.14em",
                    color: "#8f8a7a",
                    textTransform: "uppercase",
                  }}
                >
                  {t.orderNo}
                </dt>
                <dd
                  data-testid="bestellbild-nummer"
                  style={{
                    margin: 0,
                    fontFamily: "ui-monospace, Menlo, monospace",
                    color: GOLD_HELL,
                    fontSize: "0.85rem",
                    wordBreak: "break-all",
                  }}
                >
                  {daten.orderId}
                </dd>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <dt
                  style={{
                    fontSize: "0.65rem",
                    letterSpacing: "0.14em",
                    color: "#8f8a7a",
                    textTransform: "uppercase",
                  }}
                >
                  {t.date}
                </dt>
                <dd style={{ margin: 0, fontSize: "0.85rem" }}>
                  {formatiereDatum(daten.createdAt, locale)}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={speichern}
              disabled={speichert}
              style={{
                width: "100%",
                padding: "0.85rem 1rem",
                borderRadius: 12,
                border: "none",
                background: `linear-gradient(90deg, ${GOLD}, ${GOLD_HELL})`,
                color: "#141007",
                fontWeight: 800,
                fontSize: "0.95rem",
                cursor: speichert ? "wait" : "pointer",
                boxShadow: "0 10px 30px rgba(212,175,55,0.25)",
              }}
            >
              {speichert ? t.saving : `${t.save} ↓`}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
