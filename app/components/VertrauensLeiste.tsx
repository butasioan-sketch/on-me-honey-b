import TrustIcon from "@/app/components/TrustIcon";

/**
 * Vier Kaufversprechen direkt am Kaufknopf (Jonny 18.12.2026: von der Startseite unten weg,
 * dort integrieren, wo die Entscheidung fällt – Produktseite und Warenkorb).
 */
export default function VertrauensLeiste({
  punkte,
}: {
  punkte: readonly { key: string; label: string; sub: string }[];
}) {
  return (
    <ul className="vertrauen-leiste" aria-label="Kaufversprechen">
      {punkte.map((p) => (
        <li key={p.key}>
          <span className="vertrauen-icon" aria-hidden="true">
            <TrustIcon name={p.key} />
          </span>
          <span>
            <strong>{p.label}</strong>
            <small>{p.sub}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
