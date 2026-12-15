/** Schnellantwort ohne KI: wenn der Concierge (Claude) nicht erreichbar ist, beantwortet
 *  der Chat die Frage trotzdem aus demselben echten Shop-Wissen (lib/chat-wissen.ts).
 *  Rein lexikalisch: Zeilen/Sätze mit den meisten Treffern gewinnen. Keine erfundenen Werte –
 *  jede ausgegebene Zeile stammt wörtlich aus dem Wissen. */

const SYNONYME: Record<string, string[]> = {
  kosten: ["€", "preis"],
  kostet: ["€", "preis"],
  preis: ["€"],
  teuer: ["€"],
  versand: ["versand", "dhl", "dpd", "hermes", "fertigung"],
  liefern: ["versand", "lieferzeit", "fertigung", "werktage"],
  lieferung: ["versand", "lieferzeit", "werktage"],
  lange: ["werktage", "fertigung", "lieferzeit"],
  dauert: ["werktage", "fertigung", "lieferzeit"],
  zurück: ["widerruf", "rücksendung"],
  zurückgeben: ["widerruf", "rücksendung"],
  rückgabe: ["widerruf", "rücksendung"],
  umtausch: ["widerruf", "personalisiert"],
  bezahlen: ["zahlung", "zahlungsarten"],
  zahlen: ["zahlung", "zahlungsarten"],
  paypal: ["zahlung"],
  viele: ["großbestellung", "stück"],
  verein: ["großbestellung", "team"],
  firma: ["großbestellung"],
  shirt: ["t-shirt"],
  tshirt: ["t-shirt"],
  größe: ["gr."],
  größen: ["gr."],
  motiv: ["motiv", "ebene", "bild"],
  foto: ["motiv", "bild"],
  steuer: ["§ 19", "ustg"],
  mwst: ["§ 19", "ustg"],
};

// Sätze, die Anweisungen an die KI sind, nie an Kundinnen ausgeben
const ANWEISUNG =
  /(im chat|zusagen|nicht nennen|nennen\.|antworte|du bist|erfinde|verweise|niemals)/i;

function woerter(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}§€.\- ]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 || w === "§" || w === "€");
}

function kandidaten(wissen: string): string[] {
  return wissen
    .split("\n")
    .map((z) => z.replace(/^#+\s*|^-\s*/, "").trim())
    .filter((z) => z.length > 12)
    .flatMap((z) => (z.length > 260 ? z.split(/(?<=\.)\s+(?=[A-ZÄÖÜ])/) : [z]))
    .map((z) => z.trim())
    .filter((z) => z.length > 12 && !ANWEISUNG.test(z));
}

export function schnellantwort(frage: string, wissen: string): string[] {
  const begriffe = new Set<string>();
  for (const w of woerter(frage)) {
    begriffe.add(w);
    for (const s of SYNONYME[w] ?? []) begriffe.add(s);
  }
  if (begriffe.size === 0) return [];
  const bewertet = kandidaten(wissen)
    .map((z, i) => {
      const klein = z.toLowerCase();
      let punkte = 0;
      for (const b of begriffe)
        if (klein.includes(b)) punkte += b.length >= 5 ? 2 : 1;
      return { z, i, punkte };
    })
    .filter((k) => k.punkte >= 2)
    .sort((a, b) => b.punkte - a.punkte || a.i - b.i);
  const gesehen = new Set<string>();
  const out: string[] = [];
  for (const k of bewertet) {
    if (gesehen.has(k.z)) continue;
    gesehen.add(k.z);
    out.push(k.z);
    if (out.length >= 3) break;
  }
  return out;
}
