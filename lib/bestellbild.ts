// Bestellbild: „So sieht deine Bestellung aus“ – Vorder- und Rückansicht je Position.
//
// Zugriff (Sicherheit): Die Vorschaubilder werden NIE über Design- oder Bestell-IDs
// herausgegeben. Einziger Schlüssel ist die Stripe-Checkout-Session-ID, die nur der
// Käufer über die Rückleitung von Stripe kennt (wie /api/payments/checkout-status).
// Die Session wird serverseitig bei Stripe geprüft (existiert, bezahlt, nicht zu alt),
// danach wird genau die Bestellung zu dieser Session geladen und nur deren Designs.
//
// Diese Datei ist bewusst ohne Next/Stripe/DB-Importe: Abhängigkeiten werden
// hereingereicht, damit die Zugriffsprüfung ohne Netz und Datenbank testbar ist.

export const SESSION_ID_RE = /^cs_(test|live)_[A-Za-z0-9_]{1,160}$/;

/** Wie lange nach dem Bezahlen das Bestellbild über die Session-ID abrufbar ist. */
export const BESTELLBILD_GUELTIG_MS = 30 * 24 * 60 * 60 * 1000;

/** Höchstens so viele Positionen im Bestellbild (Antwortgröße begrenzen). */
export const MAX_POSITIONEN = 12;

const BILD_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
/** Nur unbedenkliche Bild-Data-URLs durchreichen (kein SVG, kein Fremd-Link). */
export const sicheresBild = (v: unknown): string | null =>
  typeof v === "string" && BILD_RE.test(v) ? v : null;

export interface BestellbildPosition {
  name: string;
  size: string;
  quantity: number;
  productId: string;
  /** null = Ansicht nicht (mehr) gespeichert, z. B. nach Löschfrist → Ersatzanzeige */
  front: string | null;
  back: string | null;
}

export interface Bestellbild {
  orderId: string;
  createdAt: string;
  items: BestellbildPosition[];
}

export interface StripeSessionInfo {
  id: string;
  status: string | null;
  payment_status: string;
  /** Unix-Sekunden (Stripe) */
  created: number;
}

export interface BestellungInfo {
  id: string;
  stripeSessionId?: string;
  createdAt: string;
  designId?: string | null;
  items: {
    name: string;
    size: string;
    quantity: number;
    productId?: string;
    designId?: string;
  }[];
}

export interface DesignVorschau {
  id: string;
  frontPreview: string | null;
  backPreview: string | null;
}

export interface BestellbildDeps {
  holeSession: (id: string) => Promise<StripeSessionInfo | null>;
  holeBestellung: (stripeSessionId: string) => Promise<BestellungInfo | null>;
  holeVorschauen: (designIds: string[]) => Promise<DesignVorschau[]>;
  jetzt?: () => number;
}

export type BestellbildErgebnis =
  | { ok: true; bild: Bestellbild }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409;
      fehler: "invalid" | "not_found" | "not_paid" | "expired" | "pending";
    };

export const istBezahlt = (
  s: Pick<StripeSessionInfo, "status" | "payment_status">,
) =>
  s.status === "complete" &&
  (s.payment_status === "paid" || s.payment_status === "no_payment_required");

export async function ladeBestellbild(
  sessionId: string,
  deps: BestellbildDeps,
): Promise<BestellbildErgebnis> {
  if (!SESSION_ID_RE.test(sessionId)) {
    return { ok: false, status: 400, fehler: "invalid" };
  }
  const session = await deps.holeSession(sessionId);
  // Unbekannte/erfundene Session: nicht von „fremd“ unterscheidbar machen
  if (!session || session.id !== sessionId) {
    return { ok: false, status: 404, fehler: "not_found" };
  }
  if (!istBezahlt(session)) {
    return { ok: false, status: 403, fehler: "not_paid" };
  }
  const jetzt = deps.jetzt ? deps.jetzt() : Date.now();
  if (jetzt - session.created * 1000 > BESTELLBILD_GUELTIG_MS) {
    return { ok: false, status: 403, fehler: "expired" };
  }
  const bestellung = await deps.holeBestellung(sessionId);
  if (!bestellung) {
    // Bezahlt, aber der Webhook hat die Bestellung noch nicht gespeichert
    return { ok: false, status: 409, fehler: "pending" };
  }
  // Doppelte Absicherung: Bestellung muss zu genau dieser Session gehören
  if (bestellung.stripeSessionId && bestellung.stripeSessionId !== sessionId) {
    return { ok: false, status: 404, fehler: "not_found" };
  }

  const positionen = bestellung.items.slice(0, MAX_POSITIONEN);
  const designIdVon = (i: BestellungInfo["items"][number]) =>
    i.designId || bestellung.designId || "";
  // Nur Designs, die in DIESER Bestellung stehen – nie IDs aus der Anfrage
  const ids = [...new Set(positionen.map(designIdVon).filter(Boolean))];
  const vorschauen = ids.length ? await deps.holeVorschauen(ids) : [];
  const nachId = new Map(vorschauen.map((v) => [v.id, v]));

  return {
    ok: true,
    bild: {
      orderId: bestellung.id,
      createdAt: bestellung.createdAt,
      items: positionen.map((i) => {
        const v = nachId.get(designIdVon(i));
        return {
          name: String(i.name || ""),
          size: String(i.size || ""),
          quantity: Math.max(1, Number(i.quantity) || 1),
          productId: String(i.productId || ""),
          front: sicheresBild(v?.frontPreview),
          back: sicheresBild(v?.backPreview),
        };
      }),
    },
  };
}

// ---------------------------------------------------------------------------
// Bestätigungs-Mail: Bestellbild als eingebettete Bilder (CID-Anhänge für Resend).
// Data-URLs im HTML blockieren viele Mailprogramme (z. B. Gmail); Inline-Anhänge
// mit content_id werden dagegen angezeigt und bleiben zusätzlich als Datei erhalten.

export interface MailAnhang {
  filename: string;
  content: string; // Base64 ohne Data-URL-Präfix
  content_type: string;
  content_id: string;
}

const MAIL_TXT: Record<string, { title: string; front: string; back: string }> =
  {
    de: {
      title: "Dein Bestellbild – so sieht deine Bestellung aus",
      front: "Vorne",
      back: "Hinten",
    },
    en: {
      title: "Your order picture – this is what you ordered",
      front: "Front",
      back: "Back",
    },
    ro: {
      title: "Imaginea comenzii tale – așa arată comanda ta",
      front: "Față",
      back: "Spate",
    },
  };

export function baueBestellbildMail(
  vorschauen: DesignVorschau[],
  locale = "de",
): { html: string; attachments: MailAnhang[] } {
  const t = MAIL_TXT[locale] || MAIL_TXT.de;
  const attachments: MailAnhang[] = [];
  const bloecke: string[] = [];
  vorschauen.slice(0, 3).forEach((v, n) => {
    const zellen: string[] = [];
    for (const [seite, url, label] of [
      ["vorne", v.frontPreview, t.front],
      ["hinten", v.backPreview, t.back],
    ] as const) {
      const bild = sicheresBild(url);
      if (!bild) continue;
      const m = /^data:(image\/(png|jpeg));base64,(.+)$/.exec(bild)!;
      const cid = `bestellbild-${n + 1}-${seite}`;
      attachments.push({
        filename: `bestellbild-${n + 1}-${seite}.${m[2] === "png" ? "png" : "jpg"}`,
        content: m[3],
        content_type: m[1],
        content_id: cid,
      });
      zellen.push(
        `<td style="padding:6px;text-align:center;vertical-align:top"><p style="color:#f3d27a;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;margin:0 0 6px">${label}</p><img src="cid:${cid}" alt="${label}" width="220" style="max-width:220px;width:100%;border-radius:10px;border:1px solid #3a2f12;background:#111"/></td>`,
      );
    }
    if (zellen.length) {
      bloecke.push(
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:8px"><tr>${zellen.join("")}</tr></table>`,
      );
    }
  });
  if (!bloecke.length) return { html: "", attachments: [] };
  return {
    html: `<div style="background:#111;border:1px solid #3a2f12;border-radius:12px;padding:16px;margin-bottom:24px"><p style="color:#d4af37;font-size:12px;font-weight:700;letter-spacing:0.08em;margin:0 0 12px">${t.title}</p>${bloecke.join("")}</div>`,
    attachments,
  };
}
