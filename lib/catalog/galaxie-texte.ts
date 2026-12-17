// Texte der Produkt-Walze (Startseite/Kategorien) in DE/RO/EN (15.12.2026).
// Deutsch bleibt Vorgabe; RO/EN greifen, wenn der Besucher die Sprache umstellt.
import type { Locale } from "@/lib/i18n";

/** Kategorie-Namen (Leiste, Karte) und Kurznamen (Scheiben-Beschriftung), nach Kategorie-Slug. */
export const KATEGORIE: Record<
  Exclude<Locale, "de">,
  Record<string, { name: string; kurz: string }>
> = {
  ro: {
    bekleidung: { name: "Îmbrăcăminte & modă", kurz: "Modă" },
    taschen: { name: "Genți & accesorii", kurz: "Genți" },
    wohnen: { name: "Casă & decor", kurz: "Casă" },
    geschenke: { name: "Cadouri & birou", kurz: "Cadouri" },
    tassen: { name: "Căni & pahare", kurz: "Căni" },
    caps: { name: "Șepci & pălării", kurz: "Șepci" },
    teller: { name: "Farfurii & ceramică", kurz: "Ceramică" },
    stifte: { name: "Pixuri & instrumente de scris", kurz: "Pixuri" },
    schuhe: { name: "Încălțăminte", kurz: "Pantofi" },
  },
  en: {
    bekleidung: { name: "Clothing & fashion", kurz: "Fashion" },
    taschen: { name: "Bags & accessories", kurz: "Bags" },
    wohnen: { name: "Home & decor", kurz: "Home" },
    geschenke: { name: "Gifts & office", kurz: "Gifts" },
    tassen: { name: "Mugs & cups", kurz: "Mugs" },
    caps: { name: "Caps & headwear", kurz: "Caps" },
    teller: { name: "Plates & ceramics", kurz: "Ceramics" },
    stifte: { name: "Pens & writing", kurz: "Pens" },
    schuhe: { name: "Shoes", kurz: "Shoes" },
  },
};

export interface WalzenTexte {
  gestalten: string;
  jetztGestalten: string;
  ansehen: string;
  kategorieEntdecken: string;
  produkt: string;
  produkte: string;
  vonN: (i: number, n: number) => string;
  vorheriges: string;
  naechstes: string;
  kategorien: string;
  anhalten: string;
  fortsetzen: string;
  hilfeEinzeln: string;
  hilfe: string;
  hinweisCryptex: string;
  hinweis: string;
  /** Anstupser beim ersten Besuch: kurze Geste über der Bühne */
  anstupser: string;
  baldVerfuegbar: string;
  endpreis: string;
  versandkosten: string;
  farben: Record<string, string>;
  rolle: { cryptex: string; galaxie: string };
  kicker: string;
  titel: (z: number) => string;
  untertitel: (k: number) => string;
}

export const WALZE: Record<Locale, WalzenTexte> = {
  de: {
    gestalten: "Gestalten",
    jetztGestalten: "Jetzt gestalten",
    ansehen: "Ansehen",
    kategorieEntdecken: "Kategorie entdecken",
    produkt: "Produkt",
    produkte: "Produkte",
    vonN: (i, n) => `Produkt ${i} von ${n}`,
    vorheriges: "Vorheriges Produkt",
    naechstes: "Nächstes Produkt",
    kategorien: "Kategorien",
    anhalten: "Bewegung anhalten",
    fortsetzen: "Bewegung fortsetzen",
    hilfeEinzeln: "Pfeiltasten links und rechts wechseln das Produkt.",
    hilfe:
      "Pfeiltasten links und rechts wechseln das Produkt, hoch und runter die Kategorie.",
    hinweisCryptex: "Scheibe wählen · Bahn ziehen oder Pfeile nutzen",
    anstupser: "wischen",
    hinweis: "Zum Drehen ziehen oder wischen",
    baldVerfuegbar: "Bald verfügbar",
    endpreis: "Endpreis · § 19 UStG keine USt. · zzgl.",
    versandkosten: "Versandkosten",
    farben: { weiss: "Weiß", schwarz: "Schwarz" },
    rolle: { cryptex: "Produkt-Cryptex", galaxie: "Produkt-Galaxie" },
    kicker: "Shop · Wähle eine Kategorie",
    titel: (z) => `ON ME HONEY B – ${z} Produkte mit deinem Motiv`,
    untertitel: (k) =>
      `${k} Kategorien im Cryptex, das gewählte Produkt steht auf der Bühne.`,
  },
  ro: {
    gestalten: "Personalizează",
    jetztGestalten: "Personalizează acum",
    ansehen: "Vezi",
    kategorieEntdecken: "Descoperă categoria",
    produkt: "produs",
    produkte: "produse",
    vonN: (i, n) => `Produsul ${i} din ${n}`,
    vorheriges: "Produsul anterior",
    naechstes: "Produsul următor",
    kategorien: "Categorii",
    anhalten: "Oprește mișcarea",
    fortsetzen: "Continuă mișcarea",
    hilfeEinzeln: "Săgețile stânga și dreapta schimbă produsul.",
    hilfe: "Săgețile stânga și dreapta schimbă produsul, sus și jos categoria.",
    hinweisCryptex: "Alege discul · trage sau folosește săgețile",
    anstupser: "glisează",
    hinweis: "Trage sau glisează pentru a roti",
    baldVerfuegbar: "În curând",
    endpreis: "Preț final · fără TVA (§ 19 UStG) · plus",
    versandkosten: "transport",
    farben: { weiss: "Alb", schwarz: "Negru" },
    rolle: { cryptex: "Cryptex de produse", galaxie: "Galaxie de produse" },
    kicker: "Magazin · Alege o categorie",
    titel: (z) => `ON ME HONEY B – ${z} produse cu motivul tău`,
    untertitel: (k) => `${k} categorii în Cryptex, produsul ales stă pe scenă.`,
  },
  en: {
    gestalten: "Design",
    jetztGestalten: "Design now",
    ansehen: "View",
    kategorieEntdecken: "Explore category",
    produkt: "product",
    produkte: "products",
    vonN: (i, n) => `Product ${i} of ${n}`,
    vorheriges: "Previous product",
    naechstes: "Next product",
    kategorien: "Categories",
    anhalten: "Pause motion",
    fortsetzen: "Resume motion",
    hilfeEinzeln: "Left and right arrow keys change the product.",
    hilfe:
      "Left and right arrow keys change the product, up and down the category.",
    hinweisCryptex: "Pick a disc · drag or use the arrows",
    anstupser: "swipe",
    hinweis: "Drag or swipe to rotate",
    baldVerfuegbar: "Coming soon",
    endpreis: "Final price · no VAT (§ 19 UStG) · plus",
    versandkosten: "shipping",
    farben: { weiss: "White", schwarz: "Black" },
    rolle: { cryptex: "Product cryptex", galaxie: "Product galaxy" },
    kicker: "Shop · Pick a category",
    titel: (z) => `ON ME HONEY B – ${z} products with your design`,
    untertitel: (k) =>
      `${k} categories in the cryptex, the chosen product takes the stage.`,
  },
};
