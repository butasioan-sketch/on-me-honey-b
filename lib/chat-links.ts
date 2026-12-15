// Zerlegt eine Concierge-Antwort in Text- und Link-Stücke. Nur bekannte relative Shop-Pfade werden
// zu Links; alles andere bleibt Text (React rendert es escaped, kein innerHTML → XSS-sicher).

export type ChatStueck =
  | { art: "text"; text: string }
  | { art: "link"; href: string; text: string };

const SEITEN =
  "product|categories|versand|agb|widerruf|grossbestellung|so-gehts|faq|impressum|datenschutz|tracking|cart";

// Optional als Markdown [Text](/pfad), sonst nackter Pfad. Vor dem Pfad kein Buchstabe/Ziffer/„/“
// (sonst wäre es Teil einer URL wie https://x.de/agb), Segmente nur aus [A-Za-z0-9-].
const MUSTER = new RegExp(
  String.raw`\[([^\]\n]{1,80})\]\((\/(?:${SEITEN})(?:\/[A-Za-z0-9-]{1,40})?)\)|(?<![\w/.:])(\/(?:${SEITEN})(?:\/[A-Za-z0-9-]{1,40})?)(?![\w/-])`,
  "g",
);

export function teileChatText(text: string): ChatStueck[] {
  const stuecke: ChatStueck[] = [];
  let pos = 0;
  for (const m of text.matchAll(MUSTER)) {
    const start = m.index ?? 0;
    if (start > pos)
      stuecke.push({ art: "text", text: text.slice(pos, start) });
    const href = m[2] ?? m[3];
    stuecke.push({ art: "link", href, text: m[1] ?? href });
    pos = start + m[0].length;
  }
  if (pos < text.length) stuecke.push({ art: "text", text: text.slice(pos) });
  return stuecke;
}
