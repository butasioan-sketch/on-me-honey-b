# Themen-Vorlagen – ON ME HONEY B

Bewährte Animationen und Präsentationsbausteine, die getestet und live sind. Jede Vorlage nennt
die Idee, wo sie wohnt, die Regeln, die sie „aus einem Guss“ halten, und wie sie geprüft wurde.
Neue Ideen kommen erst hierher, wenn sie auf Handy und Desktop ohne Fehler laufen
(Jonny 16.12.2026: „direkt testen, wenn gut als Themen-Vorlage speichern, dann deployen“).

## Grundregeln für alle Vorlagen

- **Farbe:** Gold `#e9b547` trägt das System, Hell `#f6dc93`, Grund dunkler Bernstein
  (`#0c0907` → `#2a1a0b`). Die Kategoriefarbe (`akzentFuer(slug)`, `lib/catalog/galaxie-farben.ts`)
  ist nur ein **Schimmer** (≤ 35 %), nie Fläche. Kein kaltes Blau/Silber.
- **Form:** Waben (spitze Sechsecke, Höhe = Breite · 2/√3). Keine Säulen, Bögen, Podeste.
- **Bewegung:** nur `transform`/`opacity`; aus bei `prefers-reduced-motion` und
  `html[data-leistung="spar"]`.
- **Produkt bleibt weiß:** Licht und Tönung nie so stark, dass weiße Rohlinge beige wirken.
- **Prüfung:** Handy (adb + CDP), 11 Bildschirmgrößen (`tests/e2e/bildschirmgroessen.spec.ts`),
  JS-Fehler 0, CI grün.

## 1. Waben-Cryptex (Kategoriewahl)

- **Wo:** `app/components/galaxie/WabenCryptex.tsx`, CSS-Block „Waben“ in `app/globals.css`.
- **Idee:** HTML/CSS-3D-Prismen; beim Wechsel rollen die Waben wie ein Zahlenschloss
  und rasten mit Goldpuls und Vibration (10 ms) ein. Aktive Wabe: Goldrand + Kategorieschimmer.
- **Regeln:** Größe `clamp(52px, min(8vw, 8.5svh), 88px)` – Breite **und** Höhe begrenzen
  (flache Laptops behalten ≥ 400 px Bühne). Handy: zwei versetzte Reihen à 4.
- **Konzept:** `docs/WABEN-CRYPTEX-KONZEPT.md`. Live seit #107.

## 2. Wechsel-Moment (Produkt löst sich auf / baut sich auf)

- **Wo:** `app/components/galaxie/Mittelbuehne.tsx`.
- **Idee:** Altes Produkt löst sich hinter einer Waben-Scanlinie von oben nach unten auf,
  das neue baut sich von unten auf und setzt mit leichtem Überschwingen auf.
- **Regel:** Scheitert das Laden, löst sich das alte trotzdem auf – nie ein Produkt unter
  falschem Namen (#107).

## 3. Wabenfeld (Seitenhintergrund)

- **Wo:** `.arena-seite::before` in `app/globals.css` (Warenkorb, So geht's).
- **Idee:** Feines Goldwabenmuster am unteren Rand, nach oben ausgeblendet (Maske), Deckkraft 0,22.
- **Kachel:** 42 × 72,75 px, Pfad `M21 0l21 12.12v24.25L21 48.5 0 36.37V12.12zM21 48.5v24.25`
  (nahtlos geprüft). Live seit #108.

## 4. Vorladen (gefühlte Geschwindigkeit)

- **Wo:** `vorladen()` in `app/components/galaxie/ProduktGalaxie.tsx`.
- **Idee:** Finger/Maus/Fokus auf einer Wabe lädt das Modell dieser Kategorie schon; steht ein
  Produkt, kommen nach 1,5 s die Nachbarn leise nach (`priority: "low"`, Antwort ganz lesen →
  HTTP-Cache 1 Tag). Aus nur bei Datensparmodus. Live seit #109.

## 5. Waben-Vitrine (Teilen-Bild)

- **Wo:** `app/product/[id]/opengraph-image.tsx` (beim Bauen je Produkt erzeugt).
- **Idee:** Wer ein Produkt teilt (WhatsApp, Instagram, X), zeigt eine goldene Vitrine: das
  3D-Produktfoto in einer Wabe mit Goldverlauf-Rahmen vor Honigwaben, Glut in Kategoriefarbe,
  Name in Noto Serif, „Mit deinem Motiv – live in 3D gestaltet“, Knopf „Jetzt gestalten →“.
- **Regeln:** Vitrinenlicht per `multiply` – Mitte reinweiß, nur der Rand warm
  (zu starke Tönung machte die Rohlinge beige, verworfen). Keine Preise im Bild
  (Plattformen speichern Bilder lange). Schriften: `assets/fonts/` (OFL).

## 6. Pollenstrom (Licht statt Linien)

- **Wo:** `Pollenstrom` und `Kardanringe` in `app/components/galaxie/GalaxieSzene.tsx`.
- **Idee:** Keine gezeichneten Kreise mehr. Bahnen und Kardanringe bestehen aus goldenen
  Funken (`points`, additiv, weiche Lichttextur), die in Grüppchen mit Lücken kreisen –
  vorne hell, hinten verglüht, gegenläufig, im Wechsel schneller. Der innerste Schwarm trägt
  die Kategoriefarbe, die äußeren bleiben Honiggold.
- **Regeln:** Gleiches Prinzip wie vorher: Deckkraft folgt der Aktivität (Wechsel/Wischen),
  in Ruhe unsichtbar und ohne Rechenarbeit; Bewegung des Gyroskops bleibt, rastet bei
  Fortschritt 1 exakt ein. Feste Zufallssaat je Ring (kein Flackern beim Neuaufbau).

## 7. Schaufensterpuppen-Anprobe (Kleidung an Figur, 360°) – VERWORFEN

- **Wo:** `lib/anprobe.ts`, `Puppe` in `app/components/Shirt3D.tsx`, Umschalter in
  `app/components/GlbStudio.tsx`; Erzeugung `scripts/anprobe/baue.sh` → `public/models/anprobe/`.
- **Idee:** Kunde wählt „Anprobe: Frau / Mann / Junge / Mädchen“ und sieht sein Kleidungsstück mit
  seinem Motiv an einer neutralen Figur in echter Größe, 360° drehbar. Kein Selfie (kostenlos nicht
  realistisch, Jonny 17.12.2026), bewusst Schaufensterpuppe: glatter Kopf, mattes Bronze-Graphit
  (`#4b4038`, Goldschimmer) – das weiße Produkt hebt sich ab, nie unheimlich.
- **Körper:** MakeHuman-Basismodell + Macro-Targets (CC0 1.0, auch Exporte frei), Dezimeter → Meter,
  Füße auf y = 0, Kopf per Taubin-Glättung (schrumpft nicht) zur Puppenform.
- **Passung (das Wichtige):** Nicht den Körper ins starre Kleid biegen, sondern **Stoff an den Körper
  legen**: Kleid-Punkte im/zu nah am Körper (< 12 mm, Kinder 9 mm) entlang der Körpernormale nach
  außen schieben, Verschiebung **räumlich** glätten (Radius 4 cm) – so bewegen sich Innen- und
  Außenlage von Kragen/Saum/Ärmel gemeinsam, keine Risse. Tiefe des Kleids an den Brustkorb anpassen.
  Geschlossene Bodenflächen der Tripo-Hüllen (002, 004) erkennen und entfernen, sonst entsteht eine
  „Unterhose“. Vom Stoff verdeckte Körperflächen als Bitmaske je Paar (≈ 4,5 KB) → im Browser nicht
  gezeichnet, nichts kann durchstechen.
- **Regeln:** Puppen-GLB nie mit Draco/weld/reorder (Bitmaske hängt an der Dreiecksreihenfolge) –
  nur quantisieren. Kleid-GLB darf Draco (UV/Textur bleiben, Motiv-Decal funktioniert).
  Prüfen mit three.js-Render aus 0/40/90/180°, nicht mit Matplotlib (Painter-Fehler täuschen).
- **Status: verworfen** (Jonny 17.12.2026 nach Handy-Test: „auf keinen Fall, das machen wir nicht“).
  Nicht im Shop. Code, Pipeline und fertige Dateien liegen nur auf Zweig `feat/anprobe-puppen`
  (PR #114 geschlossen). Beim Handy-Test: Kamera zoomte aufs Shirt statt auf die Figur, Upload-Feld
  verdeckte die Puppe – wer es je wieder aufgreift, zuerst Kamera und Layout lösen.
