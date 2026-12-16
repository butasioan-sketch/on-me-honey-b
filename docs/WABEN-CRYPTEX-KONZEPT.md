# Waben-Cryptex – Theme-Update ON ME HONEY B

## GRUNDREGEL: INTEGRIEREN, NICHT NEU BAUEN

- Bestehendes Theme, Komponenten, Daten, Routen und Styles weiterverwenden.
- Erst den Code lesen: aktuelle Cryptex-Walze, 3D-Produktkarussell, Header, Footer.
- Nur die Cryptex-Walze wird ersetzt. Karussell, Footer und Shop-Logik bleiben.
- Keine neuen npm-Pakete (CSS 3D reicht). Kleine, prüfbare Commits.

## 1. Ausgangslage

- Startseite: oben horizontale Cryptex-Walze (8 Ringe = 8 Kategorien),
  darunter das 3D-Produktkarussell (z. B. Geschenke -> Mauspads).
- Gut und zu erhalten: Walze und Karussell sind gekoppelt (aktive Kategorie).
- Problem: Aus Kundensicht wirkt es wie ein kaputter Spielautomat.
  Proportionen, Perspektive und Form passen nicht zusammen.

## 2. Header schlanker

- Logo + "ON ME HONEY B – Personalisierte Textilien" links deutlich kleiner.
- Eine schmale Leiste: Logo, Sprache, Warenkorb. Kein Werbeblock.

## 3. Waben-Cryptex (ersetzt die Walze)

- 8 sechseckige Waben (Spitze oben), jede ist ein Cryptex-Ring für 1 Kategorie:
  T-Shirts 30 | Taschen 17 | Wohnen 27 | Geschenke 21 | Tassen 13 |
  Caps 06 | Keramik/Gastro 04 | Stifte 03
  -> Namen, Icons und Nummern aus den BESTEHENDEN Kategorie-Daten nehmen.
- Desktop: 8 Waben nebeneinander, abwechselnd leicht hoch/tief versetzt
  (Zickzack). Gleiche Höhe wie die alte Walze, damit nichts nach unten rutscht.
- Handy: Waben senkrecht im Zickzack, abwechselnd links/rechts versetzt,
  oben größer, nach unten leicht kleiner.
- Hexagon: clip-path: polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)

## 4. Mechanik

1. Intro: Waben erscheinen nacheinander (scale 0->1, je 100 ms versetzt).
2. Rollen: rotateX um die waagerechte Achse, mehrere halbe Umdrehungen,
   ease-out ~3 s, je Wabe 200 ms versetzt. Inhalt wechselt bei 90 Grad.
   Beim Kippen dunkelgoldene Seitenkante sichtbar (Prisma-Tiefe).
3. Einrasten: scale 1.08 + Goldglühen, optional navigator.vibrate(10).
4. Wischen auf/ab auf einer Wabe dreht nur diese Wabe (Snap).
5. Tippen/Klick: Wabe wird aktiv (größer), andere dimmen leicht ab.
6. prefers-reduced-motion: keine Animation, direkt Endzustand.
   Tastatur: Pfeiltasten + Enter.

## 5. Kopplung mit dem Karussell (PFLICHT, wie bisher)

- Waben und Karussell nutzen DENSELBEN State "aktive Kategorie"
  (gleiche Props/Events/Store wie die alte Walze).
- Wabe einrasten/antippen -> Karussell zeigt Produkte dieser Kategorie.
- Im Karussell über eine Kategoriegrenze blättern -> passende Wabe dreht mit.
- "Bewegung anhalten" stoppt Karussell UND Waben.

## 6. Design-Leitlinien (professionell, aus einem Guss)

- Stil: dunkles Braun-Schwarz, Gold (#F2BF4D), Wabenmuster im Hintergrund.
- Proportionen: Das Produkt ist der Star, die Waben sind die Steuerung.
  Wabenreihe deutlich kleiner als das Produkt, klares Größenverhältnis.
- Eine Perspektive: Waben und Karussell teilen Sichtwinkel/Fluchtpunkt,
  sie wirken wie EIN Gerät.
- Saubere Kanten, gleiche Abstände, nichts verzerrt oder flackernd.
  Bewegung nur beim ersten Laden und bei Interaktion.
- Alles Wichtige auf einen Blick (möglichst eine Bildschirmhöhe).
- Unterer Bereich/Footer mit Pflicht- und Shop-Infos bleibt UNVERÄNDERT.
- Kein Preis, keine Werbung, kein Zusatztext im Cryptex-Bereich.

## 7. Umsetzungsschritte

1. Alte Walze finden, Schnittstelle notieren (Props, Events, State).
2. Komponente WabenCryptex mit IDENTISCHER Schnittstelle anlegen.
3. Layout Desktop/Handy, dann Mechanik, dann Kopplung.
4. Header verkleinern.
5. Walze auf der Startseite gegen WabenCryptex tauschen.
6. Prüfen: Handy + Desktop, reduced-motion, Tastatur, kein Layout-Sprung,
   npm run build ohne Fehler.
7. Deploy: ./p deploy "Waben-Cryptex ersetzt Walze, Header schlanker"
