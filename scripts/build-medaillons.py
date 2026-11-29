"""Rundes Galaxie-Medaillon (256 px, Goldrand, transparent) je Sortiment-SKU und Farbe.

Quelle: public/products/<sku>/ansicht-<farbe>.webp (KI-Beispielansicht), Ziel: medaillon-<farbe>.webp.
Aufruf im Repo-Wurzelverzeichnis: python3 scripts/build-medaillons.py
"""
import re

from PIL import Image, ImageDraw

S = 4  # Supersampling für glatte Kanten


def medaillon(src: str, out: str) -> None:
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    k = min(w, h)
    im = im.crop(((w - k) // 2, (h - k) // 2, (w + k) // 2, (h + k) // 2)).resize((236, 236), Image.LANCZOS)
    mask = Image.new("L", (236 * S, 236 * S), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, 236 * S - 1, 236 * S - 1), fill=255)
    mask = mask.resize((236, 236), Image.LANCZOS)
    bild = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    bild.paste(im, (10, 10), mask)
    ring = Image.new("RGBA", (256 * S, 256 * S), (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse((6 * S, 6 * S, 250 * S, 250 * S), outline=(226, 180, 74, 255), width=8 * S)
    Image.alpha_composite(bild, ring.resize((256, 256), Image.LANCZOS)).save(out, quality=82)


def main() -> None:
    ts = open("lib/catalog/sortiment.ts", encoding="utf-8").read()
    n = 0
    for m in re.finditer(r'"(\d{3})":\s*\{(.*?)\n  \}', ts, re.S):
        sku, body = m.group(1), m.group(2)
        liste = (re.search(r"ansichten:\s*\[([^\]]*)\]", body) or [None, ""])[1]
        for farbe in re.findall(r'"(weiss|schwarz)"', liste):
            medaillon(f"public/products/{sku}/ansicht-{farbe}.webp", f"public/products/{sku}/medaillon-{farbe}.webp")
            n += 1
    print(f"{n} Medaillons erzeugt")


if __name__ == "__main__":
    main()
