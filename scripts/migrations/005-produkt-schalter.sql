-- Produkt-Schalter (Admin): einzelne Produkte im Shop aus- und wieder einschalten.
-- Keine Zeile = eingeschaltet. aktiv=false blendet das Produkt aus und sperrt den Checkout.
-- Der Schalter kann nur zusätzlich ausblenden; kaufbar bleibt nur, was lib/catalog/freigaben.ts freigibt.
CREATE TABLE IF NOT EXISTS produkt_schalter (
  sku TEXT PRIMARY KEY,
  aktiv BOOLEAN NOT NULL,
  geaendert_am TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
