import { NextResponse } from "next/server";
import { ausgeschalteteSkus } from "@/lib/produkt-schalter";

// Öffentlich: per Admin ausgeschaltete SKUs für die Client-Produktseite (app/product/[id]/page.tsx).
// Enthält nur SKU-Nummern, keine weiteren Daten. Kein Fehlerfall: ohne DB/Tabelle → { aus: [] }.
export const dynamic = "force-dynamic";

export async function GET() {
  const aus = [...(await ausgeschalteteSkus())].sort();
  return NextResponse.json(
    { aus },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    },
  );
}
