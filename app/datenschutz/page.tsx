import type { Metadata } from "next";
import SiteHeader from "@/app/components/SiteHeader";

export const metadata: Metadata = {
  alternates: { canonical: "/datenschutz" },
  title: "Datenschutz | ON ME HONEY B",
  description:
    "Datenschutzerklärung von ON ME HONEY B — Wie wir deine Daten schützen und verarbeiten.",
};

const S = {
  h2: {
    fontSize: "1.05rem",
    fontWeight: 700,
    marginTop: "2rem",
    marginBottom: "0.4rem",
    color: "#fff",
  } as const,
  p: { color: "#aaa", lineHeight: 1.75, fontSize: "0.875rem" } as const,
};

export default function DatenschutzPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(1000px 500px at 50% -10%, rgba(226,0,26,0.07), transparent 60%), linear-gradient(180deg, #0c0c0d 0%, #0a0a0a 100%)",
        color: "#fff",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <SiteHeader />
      <main
        id="main-content"
        style={{
          maxWidth: "700px",
          margin: "0 auto",
          padding: "3rem 2rem 5rem",
        }}
      >
        <p
          style={{
            color: "#D4AF37",
            fontSize: "0.72rem",
            letterSpacing: "0.22em",
            marginBottom: "0.5rem",
            textTransform: "uppercase",
            fontWeight: 600,
          }}
        >
          ON ME HONEY B
        </p>
        <h1
          style={{
            fontSize: "2rem",
            fontWeight: 900,
            marginBottom: "0.5rem",
            letterSpacing: "-0.02em",
          }}
        >
          Datenschutzerklärung
        </h1>
        <p
          style={{ color: "#888", fontSize: "0.85rem", marginBottom: "2.5rem" }}
        >
          Stand: 16. Dezember 2026 · gemäß DSGVO und TDDDG
        </p>

        <h2 style={S.h2}>Verantwortlicher</h2>
        <p style={S.p}>
          ON ME HONEY B — Angaben folgen nach Gewerbeanmeldung
          <br />
          Vollständige Anbieterkennzeichnung wird vor Aufnahme des entgeltlichen
          Angebots ergänzt.
        </p>

        <h2 style={S.h2}>Bestelldaten</h2>
        <p style={S.p}>
          Beim Kauf werden Name, E-Mail-Adresse, Lieferadresse und Zahlungsdaten
          zur Bestellabwicklung verarbeitet (Art. 6 Abs. 1 lit. b DSGVO). Wir
          speichern keine Zahlungsdaten — diese werden ausschließlich von Stripe
          verarbeitet.
        </p>

        <h2 style={S.h2}>Designdaten</h2>
        <p style={S.p}>
          Dein hochgeladenes Motiv wird verschlüsselt in unserer Datenbank (Neon
          Serverless Postgres) gespeichert, ausschließlich zur Produktion deines
          Shirts.
        </p>
        <p style={S.p}>
          Löschfristen: Entwürfe, die nicht bestellt werden, löschen wir 7 Tage
          nach dem Hochladen vollständig. Bei bezahlten Bestellungen entfernen
          wir die Bilddaten (Motiv und Vorschau) 30 Tage nach dem Versand; bei
          älteren Bestellungen ohne gespeichertes Versanddatum 60 Tage nach der
          Zahlung. Bei stornierten Bestellungen entfernen wir sie 30 Tage nach
          der Stornierung. Zusammen mit den Bilddaten löschen wir auch Texte,
          die du für dein Motiv eingegeben hast. Solange eine Bestellung geklärt
          wird (z. B. bei einer Reklamation), bleiben die Bilddaten bis zum
          Abschluss erhalten. Die Bestelldaten selbst (Beträge, Anschrift,
          Positionen) bewahren wir wegen der gesetzlichen Aufbewahrungspflichten
          auf. Auf Anfrage löschen wir Motive auch früher.
        </p>

        <h2 style={S.h2}>Stripe (Zahlungsdienstleister)</h2>
        <p style={S.p}>
          Zahlungen werden über Stripe Inc. (185 Berry Street, San Francisco, CA
          94107, USA) abgewickelt. Stripe verarbeitet Zahlungsdaten gemäß
          eigener Datenschutzrichtlinie:{" "}
          <a href="https://stripe.com/privacy" style={{ color: "#888" }}>
            stripe.com/privacy
          </a>
        </p>

        <h2 style={S.h2}>E-Mail-Versand</h2>
        <p style={S.p}>
          Bestellbestätigungen werden über Resend (resend.com) versendet. Dabei
          wird deine E-Mail-Adresse zur Zustellung der Transaktions-E-Mail
          genutzt. Kein E-Mail-Marketing ohne explizite Einwilligung.
        </p>

        <h2 style={S.h2}>Anfrage für Großbestellungen</h2>
        <p style={S.p}>
          Wenn du unser Anfrageformular für Bestellungen über 20 Stück nutzt,
          verarbeiten wir Name, E-Mail, freiwillig Telefon und Firma, gewünschte
          Produkte, Stückzahl, Wunschtermin und deine Nachricht, um dir ein
          Angebot zu erstellen und es mit dir abzustimmen. Rechtsgrundlage ist
          Art. 6 Abs. 1 lit. b DSGVO (vorvertragliche Maßnahmen). Die Anfrage
          wird in unserer Datenbank bei Neon (Auftragsverarbeitung) gespeichert
          und per Resend als E-Mail an uns übermittelt. Zum Schutz vor
          Missbrauch wird deine IP-Adresse kurzzeitig zur Begrenzung der
          Anfragen verarbeitet (Art. 6 Abs. 1 lit. f DSGVO), nicht gespeichert.
          Kommt kein Auftrag zustande, löschen wir die Anfrage spätestens nach 6
          Monaten; kommt ein Auftrag zustande, gelten die gesetzlichen
          Aufbewahrungsfristen (§ 147 AO, § 257 HGB).
        </p>

        <h2 style={S.h2}>Cookies & LocalStorage</h2>
        <p style={S.p}>
          Wir nutzen Browser-LocalStorage für den Warenkorb und deine
          Spracheinstellung — ohne Tracking-Zweck. Analyse- und
          Marketing-Cookies (Google Analytics, Meta Pixel, TikTok) werden erst
          nach deiner ausdrücklichen Einwilligung über den Cookie-Banner
          aktiviert. Du kannst diese Einwilligung jederzeit zurückziehen (Seite
          neu laden → Cookie-Banner erscheint erneut).
        </p>

        <h2 style={S.h2}>Deine Rechte</h2>
        <p style={S.p}>
          Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung
          der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15–21
          DSGVO). Kontaktmöglichkeit für Anfragen folgt nach Gewerbeanmeldung
          (siehe Impressum). Außerdem besteht ein Beschwerderecht bei der
          zuständigen Datenschutzbehörde.
        </p>

        <h2 style={S.h2}>Hosting</h2>
        <p style={S.p}>
          Der Shop wird auf Vercel Inc. (340 S Lemon Ave #4133, Walnut, CA
          91789, USA) gehostet. Vercel verarbeitet IP-Adressen und Server-Logs
          gemäß eigener Datenschutzrichtlinie.
        </p>
      </main>
    </div>
  );
}
