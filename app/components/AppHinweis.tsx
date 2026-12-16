"use client";

// App-Hinweis (Jonny 16.12.2026): nicht drängeln. Chrome blendet bei installierbaren Seiten
// selbst ein Installations-Banner ein; preventDefault() unterdrückt es. Stattdessen steht
// im Footer ein leiser Link, der nur erscheint, wenn eine Installation wirklich möglich ist.
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";

type InstallEreignis = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const TEXT: Record<Locale, string> = {
  de: "Als App installieren",
  en: "Install as app",
  ro: "Instalează ca aplicație",
};

// Das Ereignis kommt oft, bevor der Footer gerendert ist: einmal global auffangen
let gemerkt: InstallEreignis | null = null;
const hoerer = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    gemerkt = e as InstallEreignis;
    hoerer.forEach((h) => h());
  });
  window.addEventListener("appinstalled", () => {
    gemerkt = null;
    hoerer.forEach((h) => h());
  });
}

export default function AppHinweis({ locale }: { locale: Locale }) {
  const ereignis = useSyncExternalStore(
    (h) => {
      hoerer.add(h);
      return () => {
        hoerer.delete(h);
      };
    },
    () => gemerkt,
    () => null,
  );
  if (!ereignis) return null;
  return (
    <button
      type="button"
      className="plt-footer-link app-hinweis"
      data-testid="app-hinweis"
      onClick={async () => {
        await ereignis.prompt();
        await ereignis.userChoice.catch(() => null);
        // ein Ereignis ist nur einmal nutzbar
        gemerkt = null;
        hoerer.forEach((h) => h());
      }}
    >
      {TEXT[locale] ?? TEXT.de}
    </button>
  );
}
