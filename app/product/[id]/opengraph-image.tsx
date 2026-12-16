import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { CATALOG, getProductById } from "@/lib/catalog/families";
import { PRODUCTS_133 } from "@/lib/products-all-133";
import { CATEGORIES } from "@/lib/categories";
import { akzentFuer } from "@/lib/catalog/galaxie-farben";

/**
 * Teilen-Bild je Produkt (Jonny 16.12.2026): wer ein Produkt per WhatsApp/Instagram teilt,
 * zeigt eine goldene Vitrine – das 3D-Produktfoto in einer Wabe vor Honigwaben,
 * dieselbe Bildsprache wie der Waben-Cryptex. Wird beim Bauen je Produkt einmal erzeugt.
 * Vorlage: docs/THEMEN-VORLAGEN.md („Waben-Vitrine“).
 */
export const alt = "ON ME HONEY B – Produkt mit deinem Motiv";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;

export async function generateStaticParams() {
  const ids = new Set(Object.keys(CATALOG));
  for (const { shopId } of Object.values(CATALOG)) if (shopId) ids.add(shopId);
  return [...ids].map((id) => ({ id }));
}

const GOLD = "#e9b547";
const HELL = "#f6dc93";
// Spitze Wabe: Breite W, Höhe W·2/√3
const W = 380;
const H = Math.round((W * 2) / Math.sqrt(3));
const wabe = (w: number, h: number) =>
  `${w / 2},0 ${w},${h / 4} ${w},${(h * 3) / 4} ${w / 2},${h} 0,${(h * 3) / 4} 0,${h / 4}`;
const svg = (s: string) =>
  `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;

// Wabenmuster wie auf Warenkorb/So geht's, hier größer und als ganzes Feld
const MUSTER = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><pattern id="p" width="56" height="97" patternUnits="userSpaceOnUse"><path d="M28 0l28 16.17v32.33L28 64.67 0 48.5V16.17zM28 64.67V97" fill="none" stroke="${GOLD}" stroke-width="1.2"/></pattern><radialGradient id="r" cx="0.3" cy="0.5" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0.06"/></radialGradient><mask id="m"><rect width="1200" height="630" fill="url(#r)"/></mask></defs><rect width="1200" height="630" fill="url(#p)" mask="url(#m)" opacity="0.35"/></svg>`,
);
// Goldrahmen der Vitrine mit Verlauf
const RAHMEN = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 28}" height="${H + 32}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c2"/><stop offset="0.45" stop-color="${GOLD}"/><stop offset="1" stop-color="#9a6b1c"/></linearGradient></defs><polygon points="${wabe(W + 28, H + 32)}" fill="url(#g)"/></svg>`,
);

async function vitrine(sku: string): Promise<string | null> {
  try {
    const roh = await readFile(
      join(process.cwd(), "public", "products", sku, "glb.webp"),
    );
    const maske = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><polygon points="${wabe(W, H)}" fill="#fff"/></svg>`,
    );
    // Vitrinenlicht: warme Mitte, zum Rand dunkler Bernstein – das kalte Studiograu wird Honiglicht
    const licht = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="l" cx="0.5" cy="0.42" r="0.62"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fdf4e4"/><stop offset="1" stop-color="#b88a4e"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#l)"/></svg>`,
    );
    const png = await sharp(roh)
      .resize(W, H, { fit: "cover", position: "centre" })
      .composite([
        { input: licht, blend: "multiply" },
        { input: maske, blend: "dest-in" },
      ])
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const rec = getProductById(id);
  const sku = rec?.sku ?? "001";
  const produkt = PRODUCTS_133.find((p) => p.sku === sku);
  const kat = CATEGORIES.find((c) => c.id === produkt?.category);
  const name = produkt?.name.de ?? rec?.name ?? "Dein Produkt";
  const akzent = kat ? akzentFuer(kat.slug) : GOLD;
  const [serif, sansFett, bild, logo] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/NotoSerif-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/NotoSans-Bold.ttf")),
    vitrine(sku),
    readFile(join(process.cwd(), "public/logo.png"), "base64"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: `radial-gradient(circle at 28% 52%, ${akzent}33 0%, #2a1a0b 38%, #0c0907 78%)`,
          fontFamily: "Sans",
        }}
      >
        <img
          alt=""
          src={MUSTER}
          width={1200}
          height={630}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        {/* Vitrine: Goldwabe mit Produktfoto */}
        <div
          style={{
            position: "absolute",
            left: 96,
            top: (630 - H - 32) / 2,
            width: W + 28,
            height: H + 32,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <img
            alt=""
            src={RAHMEN}
            width={W + 28}
            height={H + 32}
            style={{ position: "absolute", left: 0, top: 0 }}
          />
          {bild ? (
            <img src={bild} width={W} height={H} alt="" />
          ) : (
            <div style={{ display: "flex" }} />
          )}
        </div>
        {/* Text */}
        <div
          style={{
            position: "absolute",
            left: 580,
            top: 0,
            width: 560,
            height: 630,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <img
              alt=""
              src={`data:image/png;base64,${logo}`}
              width={52}
              height={52}
              style={{ borderRadius: 26 }}
            />
            <div
              style={{
                fontSize: 24,
                letterSpacing: 3,
                color: HELL,
              }}
            >
              ON ME HONEY B
            </div>
          </div>
          {kat ? (
            <div
              style={{
                marginTop: 34,
                fontSize: 22,
                letterSpacing: 2,
                textTransform: "uppercase",
                color: akzent,
              }}
            >
              {kat.name}
            </div>
          ) : null}
          <div
            style={{
              marginTop: 10,
              fontFamily: "Serif",
              fontSize: name.length > 28 ? 50 : 62,
              lineHeight: 1.12,
              color: "#fbefc9",
            }}
          >
            {name}
          </div>
          <div
            style={{
              marginTop: 8,
              width: 96,
              height: 3,
              background: `linear-gradient(90deg, ${GOLD}, transparent)`,
            }}
          />
          <div
            style={{
              marginTop: 22,
              fontFamily: "Serif",
              fontSize: 30,
              color: "#e8d7ad",
            }}
          >
            Mit deinem Motiv – live in 3D gestaltet
          </div>
          <div
            style={{
              marginTop: 40,
              display: "flex",
              alignSelf: "flex-start",
              padding: "14px 30px",
              borderRadius: 40,
              border: `2px solid ${GOLD}`,
              color: HELL,
              fontSize: 26,
              background: "rgba(233,181,71,0.12)",
            }}
          >
            Jetzt gestalten →
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Serif", data: serif, weight: 400, style: "normal" },
        { name: "Sans", data: sansFett, weight: 700, style: "normal" },
      ],
    },
  );
}
