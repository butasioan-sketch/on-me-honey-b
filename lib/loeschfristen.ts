// Löschfristen für hochgeladene Kundenmotive (Inhaber-Entscheidung 16.12.2026).
//
// Reine Auswahl-Logik ohne Datenbank – testbar in tests/e2e/loeschfristen.spec.ts.
// Ausgeführt täglich von app/api/loeschfristen-cron (lib/loeschfristen-db.ts).
//
// 1. Unbezahlte Entwürfe: Zeile in `designs`, nicht eingefroren und von keiner Bestellung
//    referenziert (orders.design_id oder items[].designId) → 7 Tage nach Anlage komplett löschen.
// 2. Bezahlte Motive: Bilddaten (front_image, back_image, front_preview, back_preview,
//    zones_data, Bilder im Snapshot orders.print_job) 30 Tage nach Versand entfernen.
//    Versendet = Status "shipped" oder "delivered" (Admin setzt ihn über PATCH /api/orders,
//    die Sendungsverfolgung app/tracking zeigt denselben Status). Zeitpunkt = orders.shipped_at
//    (seit Migration 006). Ältere Bestellungen ohne shipped_at: Rückfall „bezahlt vor mehr als
//    60 Tagen“ (orders.created_at = Zahlungszeitpunkt, die Bestellung entsteht im Stripe-Webhook).
//    Der Bestelldatensatz (Beträge, Adresse, Positionen, Platzierungswerte) bleibt – Rechnungspflicht.
//    Stornierte Bestellungen (Status "cancelled"): Bilddaten 30 Tage nach der Stornierung
//    (orders.cancelled_at, Migration 006; ohne Zeitpunkt Rückfall 60 Tage nach Anlage).
//    Mit den Bildern werden auch die Kundentexte im Design (designs.meta) entfernt.
// 3. Nie angefasst: Bestellungen mit Status on_hold (auch für Reklamationen zu setzen) sowie
//    alle Motive, die an einer noch nicht fälligen Bestellung hängen.

export const ENTWURF_FRIST_TAGE = 7;
export const NACH_VERSAND_FRIST_TAGE = 30;
export const RUECKFALL_BEZAHLT_TAGE = 60;

/** Hinweistext für Admin-Ansicht und Druck-PDF, wenn die Bilddaten gelöscht wurden. */
export const MOTIV_GELOESCHT_HINWEIS = "Motiv gelöscht (Löschfrist)";

/** Status, die als „versendet“ gelten. */
export const VERSENDET_STATUS = ["shipped", "delivered"] as const;
/** Stornierte Bestellungen – Frist läuft ab orders.cancelled_at. */
export const STORNIERT_STATUS = ["cancelled"] as const;
/** Abgeschlossene Bestellungen, deren Motive nach Frist entfernt werden. */
export const ABGESCHLOSSEN_STATUS = [
  ...VERSENDET_STATUS,
  ...STORNIERT_STATUS,
] as const;
/** Status, deren Bestellungen nie angefasst werden. */
export const GESCHUETZTE_STATUS = ["on_hold"] as const;

const TAG_MS = 86_400_000;

type Zeitpunkt = Date | string | null | undefined;

export interface EntwurfZeile {
  id: string;
  createdAt: Zeitpunkt;
  frozenAt: Zeitpunkt;
  /** Mindestens eine Bildspalte (inkl. zones_data) ist noch gefüllt. */
  hatBilddaten: boolean;
}

export interface BestellZeile {
  id: string;
  status: string;
  /** Zahlungszeitpunkt (orders.created_at). */
  createdAt: Zeitpunkt;
  shippedAt: Zeitpunkt;
  /** Zeitpunkt der Stornierung (orders.cancelled_at, Migration 006). */
  cancelledAt?: Zeitpunkt;
  designIds: string[];
  /** orders.print_job enthält eingebettete Bilddaten (data:image…). */
  printJobHatBilder: boolean;
}

export interface LoeschAuswahl {
  /** Unbezahlte Entwürfe – Zeile komplett löschen. */
  entwuerfe: string[];
  /** Bezahlte Motive – nur Bildspalten leeren. */
  motive: string[];
  /** Bestellungen, deren print_job-Snapshot Bilddaten enthält, die zu entfernen sind. */
  printJobs: string[];
}

function ms(t: Zeitpunkt): number | null {
  if (!t) return null;
  const v = t instanceof Date ? t.getTime() : Date.parse(t);
  return Number.isFinite(v) ? v : null;
}

/** true, wenn `t` mindestens `tage` Tage vor `jetzt` liegt. Ungültige Zeitpunkte → false. */
function aelterAls(t: Zeitpunkt, tage: number, jetzt: number): boolean {
  const v = ms(t);
  return v !== null && jetzt - v >= tage * TAG_MS;
}

/** Ist die Bildlöschfrist dieser Bestellung abgelaufen? */
export function bestellungFaellig(
  b: BestellZeile,
  jetzt: Date = new Date(),
): boolean {
  if ((GESCHUETZTE_STATUS as readonly string[]).includes(b.status))
    return false;
  const n = jetzt.getTime();
  if ((STORNIERT_STATUS as readonly string[]).includes(b.status)) {
    if (ms(b.cancelledAt) !== null)
      return aelterAls(b.cancelledAt, NACH_VERSAND_FRIST_TAGE, n);
    return aelterAls(b.createdAt, RUECKFALL_BEZAHLT_TAGE, n);
  }
  if (!(VERSENDET_STATUS as readonly string[]).includes(b.status)) return false;
  if (ms(b.shippedAt) !== null)
    return aelterAls(b.shippedAt, NACH_VERSAND_FRIST_TAGE, n);
  return aelterAls(b.createdAt, RUECKFALL_BEZAHLT_TAGE, n);
}

/** Wählt aus, was heute gelöscht wird. Idempotent: bereits geleerte Motive tauchen nicht mehr auf. */
export function waehleLoeschungen(
  designs: EntwurfZeile[],
  bestellungen: BestellZeile[],
  jetzt: Date = new Date(),
): LoeschAuswahl {
  const n = jetzt.getTime();

  // Je Design alle Bestellungen, die es verwenden (eine Bestellung kann mehrere Designs haben,
  // theoretisch auch ein Design mehrere Bestellungen).
  const bestellungenJeDesign = new Map<string, BestellZeile[]>();
  for (const b of bestellungen) {
    for (const id of new Set(b.designIds.filter(Boolean))) {
      const liste = bestellungenJeDesign.get(id) ?? [];
      liste.push(b);
      bestellungenJeDesign.set(id, liste);
    }
  }

  const entwuerfe: string[] = [];
  const motive: string[] = [];
  for (const d of designs) {
    const zugehoerig = bestellungenJeDesign.get(d.id);
    if (!zugehoerig) {
      // Eingefrorene Designs ohne Bestellung (z. B. Webhook-Abbruch) nicht löschen – Klärfall.
      if (!d.frozenAt && aelterAls(d.createdAt, ENTWURF_FRIST_TAGE, n))
        entwuerfe.push(d.id);
      continue;
    }
    if (
      d.hatBilddaten &&
      zugehoerig.every((b) => bestellungFaellig(b, jetzt))
    ) {
      motive.push(d.id);
    }
  }

  const printJobs = bestellungen
    .filter((b) => b.printJobHatBilder && bestellungFaellig(b, jetzt))
    .map((b) => b.id);

  return { entwuerfe, motive, printJobs };
}

/** Design-IDs einer Bestellung aus orders.design_id und orders.items[].designId. */
export function designIdsAusBestellung(
  designId: unknown,
  items: unknown,
): string[] {
  let liste: unknown = items;
  if (typeof liste === "string") {
    try {
      liste = JSON.parse(liste);
    } catch {
      liste = [];
    }
  }
  const ids = Array.isArray(liste)
    ? liste.map((i) =>
        i && typeof i === "object"
          ? (i as { designId?: unknown }).designId
          : null,
      )
    : [];
  return Array.from(
    new Set(
      [...ids, designId].filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      ),
    ),
  );
}

/**
 * Entfernt eingebettete Bilddaten (Strings „data:image…“) rekursiv aus einem JSON-Wert.
 * Alles andere (Transforms, Platzierung, Druckvorgabe) bleibt unverändert.
 */
export function ohneBilddaten<T>(wert: T): T {
  if (typeof wert === "string") {
    return (wert.startsWith("data:image") ? null : wert) as T;
  }
  if (Array.isArray(wert)) return wert.map((v) => ohneBilddaten(v)) as T;
  if (wert && typeof wert === "object") {
    const aus: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(wert as Record<string, unknown>)) {
      aus[k] = ohneBilddaten(v);
    }
    return aus as T;
  }
  return wert;
}
