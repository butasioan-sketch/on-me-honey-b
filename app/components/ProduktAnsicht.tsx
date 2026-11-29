import Image from "next/image";
import { getSortiment, type Farbe } from "@/lib/catalog/sortiment";

/** Pfad der KI-Beispielansicht, falls für SKU + Farbe vorhanden (sonst null). */
export function ansichtSrc(sku: string, farbe?: string): string | null {
  const e = getSortiment(sku);
  if (!e || e.ansichten.length === 0) return null;
  const f = (
    farbe && e.ansichten.includes(farbe as Farbe) ? farbe : e.ansichten[0]
  ) as Farbe;
  return `/products/${sku}/ansicht-${f}.webp`;
}

/**
 * Hochwertige Produktansicht (29.11.2026, Jonny): KI-generiert (Grok), deshalb klar als
 * Beispielansicht gekennzeichnet. Das 3D-Atelier bleibt die maßgebliche Gestaltungsfläche.
 */
export default function ProduktAnsicht({
  sku,
  farbe,
  name,
}: {
  sku: string;
  farbe?: string;
  name: string;
}) {
  const src = ansichtSrc(sku, farbe);
  if (!src) return null;
  return (
    <figure className="produkt-ansicht" style={{ margin: 0 }}>
      <Image
        src={src}
        alt={`${name} – Beispielansicht`}
        width={640}
        height={640}
        sizes="(max-width: 700px) 92vw, 420px"
        style={{
          width: "100%",
          height: "auto",
          borderRadius: "14px",
          background: "#d9d9d9",
        }}
        data-testid="produkt-ansicht"
      />
      <figcaption
        style={{ fontSize: "0.72rem", color: "#a0a0a0", marginTop: "0.35rem" }}
      >
        KI-generierte Beispielansicht – der Rohling kann in Details abweichen.
      </figcaption>
    </figure>
  );
}
