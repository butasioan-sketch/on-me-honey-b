-- Löschfristen für Kundenmotive (Inhaber-Entscheidung 16.12.2026), siehe lib/loeschfristen.ts.
-- Vor dem Anwendungscode ausrollen. Idempotent.

-- Versandzeitpunkt: wird gesetzt, sobald der Admin den Status auf shipped/delivered stellt.
-- Ältere Bestellungen bleiben NULL → Rückfall „bezahlt vor mehr als 60 Tagen“.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ;

-- Stornierungszeitpunkt: Motive stornierter Bestellungen 30 Tage danach entfernen
-- (Inhaber-Entscheidung 16.12.2026). Ältere Stornos ohne Zeitpunkt → 60 Tage nach Anlage.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- Wann die Bilddaten eines bezahlten Motivs nach Ablauf der Frist entfernt wurden.
-- Admin-Ansicht und Druck-PDF zeigen dann „Motiv gelöscht (Löschfrist)“.
ALTER TABLE designs ADD COLUMN IF NOT EXISTS bilder_geloescht_am TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS designs_created_at_idx ON designs (created_at);
