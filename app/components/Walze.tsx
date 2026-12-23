"use client";
import { useState } from "react";

/**
 * Cryptex-Walze für Knopf-Beschriftungen (Jonny 18.12.2026: „so wie die Cryptex-Transition“).
 * Darüberfahren/Antippen: die Schrift rollt eine Stelle weiter wie ein Zahlenschloss.
 * Neuer Text (z. B. „+ In den Warenkorb“ → „✓ Im Warenkorb“): der alte rollt nach oben weg,
 * der neue rastet von unten ein und federt nach. Stil: .walze-* in globals.css.
 */
export default function Walze({ children }: { children: string }) {
  const [jetzt, setJetzt] = useState(children);
  const [alt, setAlt] = useState<string | null>(null);
  if (children !== jetzt) {
    setAlt(jetzt);
    setJetzt(children);
  }
  return (
    <span className="walze-fenster">
      {alt !== null ? (
        <span
          key={`${alt}→${jetzt}`}
          className="walze-band walze-dreht"
          onAnimationEnd={() => setAlt(null)}
        >
          <span aria-hidden="true">{alt}</span>
          <span>{jetzt}</span>
        </span>
      ) : (
        // zweite Zeile als CSS-Inhalt (data-t), damit Text/Vorleser nicht doppelt lesen
        <span className="walze-band" data-t={jetzt}>
          <span>{jetzt}</span>
        </span>
      )}
    </span>
  );
}
