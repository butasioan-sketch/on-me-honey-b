# Migrationen

`000-schema.sql` ist das Schema, das die App schon schreibt: orders, designs, analytics_events, reviews, newsletter_subscribers.
`001-add-indexes.sql` legt nur Indizes auf diesen Tabellen an.
`002-add-shipping-address.sql` ergänzt die im Stripe-Checkout erfasste Lieferanschrift. Vor dem Anwendungscode ausrollen.
`003-add-confirmation-email-sent.sql` merkt den Versand der Bestätigungs-E-Mail (Nachholen bei Stripe-Retry). Vor dem Anwendungscode ausrollen.
`005-produkt-schalter.sql` legt die Tabelle für die Produkt-Schalter im Admin an (`/admin/products`). Ohne Tabelle gelten alle Produkte als eingeschaltet; das Umschalten meldet dann einen Fehler.
`006-loeschfristen.sql` ergänzt `orders.shipped_at` und `designs.bilder_geloescht_am` für den täglichen Löschlauf (`/api/loeschfristen-cron`). Vor dem Anwendungscode ausrollen; ohne Spalten bricht der Löschlauf mit 503 ab, ohne etwas zu löschen.

Nicht ausführen, bevor die Dateien gelesen wurden. Auf der bestehenden Datenbank sind die CREATE-Befehle folgenlos, die ALTER-Befehle ergänzen nur fehlende Spalten.
