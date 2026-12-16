// Honig-Nacht-Palette (Jonny 13.12.2026): Grund bleibt Schwarz-Gold, jede Kategorie bekommt
// einen gedämpften Akzent aus derselben Honigfamilie. Er färbt Bahn, Lichtkranz, Funken,
// Bühnenlicht und Produktkarte. Alle Akzente haben auf #0a0a0a mindestens 4,5:1 (WCAG AA)
// und tragen dunklen Text (#16120a) als aktive Pille mit mindestens 4,5:1.

export const HONIG = {
  nacht: "#0a0a0a",
  aubergine: "#1a1020",
  gold: "#d4af37",
  goldHell: "#f2cf6b",
  creme: "#f3e2b8",
  glut: "#ffc98a",
} as const;

// „Honig braucht Blüten“ (Jonny 16.12.2026: zu dunkel, mehr Leben): jede Kategorie trägt
// eine eigene, lebendige Blütenfarbe; Gold bleibt die Klammer (Kanten, Zahlen, Schrift).
const AKZENT: Record<string, string> = {
  bekleidung: "#ffbe3b", // Honig
  taschen: "#ff8466", // Mohn
  wohnen: "#ff92b5", // Rose
  geschenke: "#e392ff", // Orchidee
  tassen: "#7cb8ff", // Kornblume
  caps: "#ffa438", // Sonnenblume
  teller: "#6fe0bf", // Minze
  stifte: "#c3e467", // Linde
};

export function akzentFuer(slug: string): string {
  return AKZENT[slug] ?? HONIG.gold;
}

/** Alle Akzente (für Tests und Kontrastprüfung) */
export const AKZENTE = AKZENT;

/** Relative Leuchtdichte nach WCAG */
export function leuchtdichte(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const kanal = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return (
    0.2126 * kanal((n >> 16) & 255) +
    0.7152 * kanal((n >> 8) & 255) +
    0.0722 * kanal(n & 255)
  );
}

export function kontrast(a: string, b: string): number {
  const [x, y] = [leuchtdichte(a), leuchtdichte(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
