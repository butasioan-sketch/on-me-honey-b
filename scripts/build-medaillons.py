"""Rundes Galaxie-Medaillon (384 px, Goldrand, transparent) je Sortiment-SKU und Farbe.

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
    im = im.crop(((w - k) // 2, (h - k) // 2, (w + k) // 2, (h + k) // 2)).resize((356, 356), Image.LANCZOS)
    mask = Image.new("L", (356 * S, 356 * S), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, 356 * S - 1, 356 * S - 1), fill=255)
    mask = mask.resize((356, 356), Image.LANCZOS)
    bild = Image.new("RGBA", (384, 384), (0, 0, 0, 0))
    bild.paste(im, (14, 14), mask)
    ring = Image.new("RGBA", (384 * S, 384 * S), (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse((8 * S, 8 * S, 376 * S, 376 * S), outline=(232, 190, 88, 255), width=10 * S)
    Image.alpha_composite(bild, ring.resize((384, 384), Image.LANCZOS)).save(out, quality=86)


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
