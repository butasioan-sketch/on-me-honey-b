// Wissen für den ON ME Concierge (app/api/chat/route.ts) – serverseitig aus den echten Shop-Quellen
// erzeugt, damit Preise, Sortiment, Kaufbarkeit, Versand und Zahlungsarten nie vom Shop abweichen.
//
// Quellen: lib/categories.ts, lib/catalog/sortiment.ts, lib/products-all-133.ts, lib/products.ts
// (getProduct = kaufbar, wie Galaxie/Produktseite), lib/pricing.ts, lib/shipping.ts, lib/delivery.ts,
// lib/order-limits.ts, lib/payment-methods.ts, lib/faq-content.ts.
// Rechtstexte (Widerruf/AGB/Gewährleistung) stehen als JSX in app/agb, app/widerruf, app/versand;
// der Block RECHT_UND_ABLAUF unten fasst sie zusammen – bei Änderungen dort bitte hier mitpflegen.
//
// Der Text ist deterministisch (keine Zeitstempel, feste Sortierung), damit Prompt-Caching greift.

import { CATEGORIES } from "./categories";
import { SORTIMENT, type SortimentEintrag } from "./catalog/sortiment";
import { PRODUCTS_133 } from "./products-all-133";
import { getProduct, getProductIncludingInactive } from "./products";
import {
  EXTRA_IMAGE_PRICE,
  INCLUDED_IMAGES,
  PRICE_BUNDLE_ESSENTIAL,
  PRICE_SHORTS,
  PRICE_TEE,
} from "./pricing";
import { COUNTRIES, SHIPPING_OPTIONS } from "./shipping";
import { DELIVERY_TEXT, PRODUCTION_DAYS } from "./delivery";
import { BULK_MIN_QUANTITY, MAX_SHOP_QUANTITY } from "./order-limits";
import {
  CHECKOUT_PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
} from "./payment-methods";
import { getFaqContent } from "./faq-content";

/** Preis im deutschen Format mit normalem Leerzeichen: 44.99 → "44,99 €". */
export function euro(n: number): string {
  return `${n.toFixed(2).replace(".", ",")} €`;
}

const FARBE: Record<string, string> = { weiss: "Weiß", schwarz: "Schwarz" };
const TECHNIK: Record<string, string> = {
  dtf: "DTF",
  sublimation: "Sublimation",
};
const A4_LANG = "Motiv bis A4 (210 × 297 mm)";

/** Shop-ID eines Katalogartikels (Live-Produkte 001/015 laufen unter 1/2, sonst SKU). */
function shopId(sku: string): string {
  return PRODUCTS_133.find((p) => p.sku === sku)?.id || sku;
}

/** Sofort bestellbar: dieselbe Regel wie Galaxie/Produktseite (getProduct liefert nur aktive). */
export function istKaufbar(
  sku: string,
  aus: ReadonlySet<string> = new Set(),
): boolean {
  return !aus.has(sku) && !!getProduct(shopId(sku));
}

function produktZeile(e: SortimentEintrag, kaufbar: boolean): string {
  const reg = PRODUCTS_133.find((p) => p.sku === e.sku);
  const laufzeit = getProductIncludingInactive(shopId(e.sku));
  // Live-Produkte haben einen Markennamen (AirFit Pro …) zusätzlich zum Katalognamen
  const name =
    laufzeit && laufzeit.id !== e.sku && laufzeit.name.de !== reg?.name.de
      ? `${laufzeit.name.de} (${reg?.name.de ?? e.rohling})`
      : (reg?.name.de ?? e.rohling);
  const material = [e.material, e.gsm ? `${e.gsm} g/m²` : ""]
    .filter(Boolean)
    .join(", ");
  const teile = [
    `${e.sku} ${name}`,
    euro(e.vk),
    kaufbar ? "KAUFBAR" : "bald",
    e.farben.map((f) => FARBE[f] ?? f).join("/"),
    e.groessen.length ? `Gr. ${e.groessen.join(", ")}` : "Einheitsgröße",
    material,
    e.technik.map((t) => TECHNIK[t] ?? t).join("/"),
    e.druckflaeche ? `Druck ${e.druckflaeche.replace(A4_LANG, "A4")}` : "",
    e.masse ? `Maße ${e.masse}` : "",
    `Rohling ${e.rohling}`,
  ];
  return `- ${teile.filter(Boolean).join(" | ")}`;
}

function katalog(aus: ReadonlySet<string>): string {
  const zeilen: string[] = [];
  for (const kat of [...CATEGORIES].sort((a, b) => a.priority - b.priority)) {
    const eintraege = PRODUCTS_133.filter(
      (p) => p.category === kat.id && SORTIMENT[p.sku] && !aus.has(p.sku),
    )
      .map((p) => SORTIMENT[p.sku])
      .sort((a, b) => a.sku.localeCompare(b.sku));
    if (eintraege.length === 0) continue;
    const kaufbar = eintraege.filter((e) => istKaufbar(e.sku, aus)).length;
    zeilen.push(
      `\n### Kategorie ${kat.id}: ${kat.name} (${kat.nameEN}) – /categories/${kat.id} – ${eintraege.length} Artikel, davon ${kaufbar} kaufbar`,
      kat.description,
      ...eintraege.map((e) => produktZeile(e, istKaufbar(e.sku, aus))),
    );
  }
  return zeilen.join("\n");
}

function versand(): string {
  const laender = COUNTRIES.map((c) => c.label).join(", ");
  const optionen = SHIPPING_OPTIONS.map(
    (o) =>
      `- ${o.carrier}: ${euro(o.price.DE)}, ${o.eta.DE} Versand (nach der Fertigung)`,
  );
  return [
    `Lieferland: nur ${laender}.`,
    ...optionen,
    `Fertigung: ${DELIVERY_TEXT.de.production} ab Zahlungseingang (Mo–Fr, ohne Feiertage), erst nach der Bestellung.`,
    `${DELIVERY_TEXT.de.total} (${PRODUCTION_DAYS.max} Werktage Fertigung + max. Versandzeit). Keine früheren oder festen Liefertermine zusagen; bei SEPA-Lastschrift beginnt die Frist am Tag nach Vertragsschluss.`,
    "Versandkosten werden vor der Bestellung im Warenkorb angezeigt. Sendungsstatus mit Bestellnummer (PLT-…) unter /tracking.",
  ].join("\n");
}

function preise(): string {
  return [
    "Alle Preise sind Endpreise in Euro. Kleinunternehmer gemäß § 19 UStG: Es wird keine Umsatzsteuer berechnet oder ausgewiesen.",
    `Im Preis enthalten sind ${INCLUDED_IMAGES} Motiv-Ebenen (vorne und hinten zusammen); jede weitere Ebene kostet +${euro(EXTRA_IMAGE_PRICE)} pro Teil.`,
    `Essential Set: 1× AirFit Pro T-Shirt (${euro(PRICE_TEE)}) + 1× AirFit Pro Shorts (${euro(PRICE_SHORTS)}) zusammen ${euro(PRICE_BUNDLE_ESSENTIAL)} statt ${euro(PRICE_TEE + PRICE_SHORTS)} – automatisch im Warenkorb, sobald beide drin sind.`,
    "Gutscheincodes (falls vorhanden) werden auf der Stripe-Bezahlseite eingegeben. Weitere Rabatte nicht erfinden.",
  ].join("\n");
}

function zahlung(): string {
  return [
    "Bezahlung über die sichere Kasse von Stripe. Angeboten werden (je nach Gerät/Land):",
    CHECKOUT_PAYMENT_METHODS.map((m) => PAYMENT_METHOD_LABEL[m]).join(", ") +
      ".",
    "Welche Zahlungsarten konkret erscheinen, zeigt die Stripe-Bezahlseite.",
  ].join("\n");
}

function grossbestellung(): string {
  return [
    `Im Shop sind bis zu ${MAX_SHOP_QUANTITY} Stück pro Bestellung möglich.`,
    `Ab ${BULK_MIN_QUANTITY} Stück (Team, Verein, Firma): Anfrageformular unter /grossbestellung. Es gibt ein individuelles Angebot mit Preis, Produktionszeit und festem Liefertermin, in der Regel innerhalb von 2 Werktagen. Keine Mengenpreise im Chat nennen.`,
  ].join("\n");
}

const RECHT_UND_ABLAUF = `## So geht's (Bestellablauf, /so-gehts)
1. Produkt öffnen – es erscheint als 3D-Modell (mit Finger/Maus drehbar).
2. Motiv hochladen (vorne und/oder hinten) und mit den Reglern Größe/Position anpassen; „360° drehen“ zeigt alle Seiten. Was im Editor zu sehen ist, wird gedruckt.
3. Größe wählen, „Jetzt bestellen“ oder in den Warenkorb.
4. Stripe-Bezahlseite: E-Mail, Lieferadresse, Zahlungsart, bezahlen. Der Vertrag kommt mit Annahme der Zahlung zustande; die Bestellbestätigung kommt per E-Mail. Vertragssprache Deutsch.
Bildqualität: empfohlen 2480 × 3508 px (300 dpi), mindestens 1000 px auf der kürzeren Seite, PNG mit transparentem Hintergrund für scharfe Kanten. Der Kunde muss die Rechte am Motiv besitzen.

## Widerruf und Rückgabe (/widerruf, /agb)
- Jedes Stück wird nach der Bestellung mit dem eigenen Motiv einzeln in Handarbeit gefertigt. Deshalb besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 1 BGB). Rücksendungen ohne Mangel sind nicht möglich (kein Umtausch wegen Größe/Gefallen).
- Gesetzliche Gewährleistung 2 Jahre ab Lieferung bleibt voll erhalten: bei Druckfehlern (verschoben, unvollständig, verfärbt), Material-/Nähfehlern, Transportschäden oder Falschlieferung.
- Reklamation: möglichst innerhalb von 14 Tagen nach Erhalt per E-Mail (Adresse im Impressum, /impressum) mit Bestellnummer und Fotos von Mangel, Etikett und Verpackung. Antwort innerhalb von 48 Stunden. Kunde wählt Nachbesserung oder Neuanfertigung; scheitert beides: Rücktritt oder Minderung. Alle Kosten trägt der Shop, auch die Rücksendung (kostenloses Rücksendeetikett). Neuanfertigung oder Erstattung innerhalb von 14 Tagen nach Eingang bzw. Prüfung der Fotos; bei offensichtlichen Mängeln meist ohne Rücksendung.
- Kein Mangel: leichte, beim Sublimationsdruck übliche Farbabweichungen Bildschirm/Druck sowie zu geringe Auflösung eines hochgeladenen Motivs, auf die beim Gestalten hingewiesen wurde.
- Pflege: bei 30 °C auf links waschen.
- Es gilt deutsches Recht. Für alles Weitere auf /agb verweisen.

## Über den Shop
ON ME HONEY B ist ein kleines Start-up: Druckvorbereitung, Druck, Pressen und Endkontrolle erfolgen selbst, in Handarbeit, ohne Lager- oder Massenproduktion. Begriffe: „Maßanfertigung“, „individuelle Fertigung“, „Atelier“.
Kontakt: E-Mail-Adresse im Impressum (/impressum). Häufige Fragen: /faq. Versand und Reklamation: /versand. Datenschutz: /datenschutz.`;

/** Erzeugt den Wissensblock. `aus` = per Admin ausgeschaltete SKUs (fehlen ganz). */
export function baueChatWissen(aus: ReadonlySet<string> = new Set()): string {
  const faq = getFaqContent("de")
    .items.map((f) => `- ${f.q} ${f.a}`)
    .join("\n");
  return [
    "# SHOP-WISSEN ON ME HONEY B (aus den Shop-Daten erzeugt)",
    "\n## Preise",
    preise(),
    "\n## Versand und Lieferzeit (/versand)",
    versand(),
    "\n## Zahlung",
    zahlung(),
    "\n## Großbestellung",
    grossbestellung(),
    "\n" + RECHT_UND_ABLAUF,
    "\n## Sortiment",
    "Format je Artikel: SKU Name | Endpreis | Status | Farben | Größen | Material | Druckverfahren | Druckfläche | Maße | Rohling (Basisartikel).",
    "Status KAUFBAR = jetzt bestellbar. Status bald = „bald verfügbar“: Produktseite ansehen geht, bestellen noch nicht; kein Datum nennen.",
    "Produktseite jedes Artikels: /product/<SKU>, z. B. /product/001. Druck A4 = Motiv bis 210 × 297 mm. DTF = DTF-Transferdruck, Sublimation = Sublimationsdruck (Motiv zieht in die Faser).",
    katalog(aus),
    "\n## FAQ (Shop-Texte zur Essential Collection; bei Abweichungen gilt das Sortiment oben)",
    faq,
  ].join("\n");
}

const CACHE = new Map<string, string>();

/** Wissensblock, je Menge ausgeschalteter SKUs einmal pro Serverinstanz erzeugt. */
export function chatWissen(aus: ReadonlySet<string> = new Set()): string {
  const key = [...aus].sort().join(",");
  let text = CACHE.get(key);
  if (!text) {
    text = baueChatWissen(aus);
    if (CACHE.size > 20) CACHE.clear();
    CACHE.set(key, text);
  }
  return text;
}
