"use client";

import { useState } from "react";

/**
 * Ein/Aus-Schalter je Produkt (Admin). Optimistisch: zeigt den neuen Zustand sofort und setzt
 * ihn zurück, wenn der Server das Speichern nicht bestätigt. Status steht als Text daneben.
 */
export default function ProduktSchalter({
  sku,
  name,
  aktivStart,
  bedienbar,
}: {
  sku: string;
  name: string;
  aktivStart: boolean;
  /** false, wenn die Schalter-Tabelle nicht lesbar ist (Speichern würde scheitern) */
  bedienbar: boolean;
}) {
  const [aktiv, setAktiv] = useState(aktivStart);
  const [speichert, setSpeichert] = useState(false);
  const [fehler, setFehler] = useState("");

  const umschalten = async () => {
    const vorher = aktiv;
    const neu = !vorher;
    setAktiv(neu);
    setSpeichert(true);
    setFehler("");
    try {
      const res = await fetch("/admin/api/produkt-schalter", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku, aktiv: neu }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        schalter?: { aktiv?: boolean };
      } | null;
      // Erfolg nur, wenn die DB den neuen Zustand zurückmeldet
      if (!res.ok || !data?.ok || data.schalter?.aktiv !== neu) {
        setAktiv(vorher);
        setFehler(
          data?.error || `Speichern fehlgeschlagen (HTTP ${res.status})`,
        );
      }
    } catch {
      setAktiv(vorher);
      setFehler("Speichern fehlgeschlagen (keine Verbindung)");
    } finally {
      setSpeichert(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={aktiv}
          aria-label={`${name} (SKU ${sku}) im Shop anzeigen`}
          data-testid={`schalter-${sku}`}
          disabled={!bedienbar || speichert}
          onClick={umschalten}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 ${
            aktiv
              ? "bg-green-600 border-green-700"
              : "bg-gray-300 border-gray-400"
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              aktiv ? "translate-x-5" : "translate-x-1"
            }`}
          />
        </button>
        <span
          className={`text-xs font-semibold ${aktiv ? "text-green-800" : "text-gray-700"}`}
          aria-live="polite"
        >
          {speichert ? "Speichert …" : aktiv ? "Ein" : "Aus"}
        </span>
      </div>
      {fehler && (
        <span role="alert" className="text-xs text-red-700">
          {fehler}
        </span>
      )}
    </div>
  );
}
