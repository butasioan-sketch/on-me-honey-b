"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import SiteHeader from "@/app/components/SiteHeader";
import type { Account } from "@/lib/konto-db";
import { kontoTitle } from "@/lib/konto-title";

const copy = {
  de: {
    confirmLogin: "Jetzt anmelden",
    soon: "Dein Konto ist bald verfügbar.",
    email: "E-Mail-Adresse deiner Bestellung",
    send: "Anmeldelink anfordern",
    sent: "Prüfe dein Postfach und den Spam-Ordner. Der Link gilt einmalig für 15 Minuten.",
    invalid:
      "Dieser Link ist ungültig oder abgelaufen. Fordere einen neuen an.",
    error: "Bitte versuche es später erneut.",
    orders: "Deine Bestellungen",
    empty: "Noch keine Bestellungen.",
    logout: "Abmelden",
    remove: "Konto löschen",
    confirm:
      "Konto endgültig löschen? Bestellungen bleiben für die Rechnungslegung erhalten.",
    status: {
      pending: "Ausstehend",
      paid: "Bezahlt",
      on_hold: "In Prüfung",
      production: "In Fertigung",
      shipped: "Versandt",
      delivered: "Zugestellt",
      cancelled: "Storniert",
    },
  },
  en: {
    confirmLogin: "Sign in now",
    soon: "Accounts are coming soon.",
    email: "Email address used for your order",
    send: "Request sign-in link",
    sent: "Check your inbox and spam folder. The link works once within 15 minutes.",
    invalid: "This link is invalid or expired. Request a new one.",
    error: "Please try again later.",
    orders: "Your orders",
    empty: "No orders yet.",
    logout: "Sign out",
    remove: "Delete account",
    confirm: "Permanently delete your account? Orders are kept for invoicing.",
    status: {
      pending: "Pending",
      paid: "Paid",
      on_hold: "Under review",
      production: "In production",
      shipped: "Shipped",
      delivered: "Delivered",
      cancelled: "Cancelled",
    },
  },
  ro: {
    confirmLogin: "Autentifică-te acum",
    soon: "Contul va fi disponibil în curând.",
    email: "Adresa de e-mail folosită la comandă",
    send: "Solicită linkul de autentificare",
    sent: "Verifică mesajele primite și folderul spam. Linkul este valabil o singură dată timp de 15 minute.",
    invalid: "Linkul este invalid sau a expirat. Solicită unul nou.",
    error: "Încearcă din nou mai târziu.",
    orders: "Comenzile tale",
    empty: "Încă nu ai comenzi.",
    logout: "Deconectare",
    remove: "Șterge contul",
    confirm: "Ștergi definitiv contul? Păstrăm comenzile pentru facturare.",
    status: {
      pending: "În așteptare",
      paid: "Plătită",
      on_hold: "În verificare",
      production: "În producție",
      shipped: "Expediată",
      delivered: "Livrată",
      cancelled: "Anulată",
    },
  },
};

const button = {
  background: "#dfbf62",
  color: "#111",
  padding: "12px 18px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: 700,
};

export default function Konto({
  enabled,
  invalid,
  account,
  token,
}: {
  enabled: boolean;
  invalid: boolean;
  account: Account | null;
  token?: string;
}) {
  const { locale } = useLocale();
  const t = copy[locale];
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">(
    "idle",
  );

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setState("busy");
    try {
      const result = await fetch("/api/konto/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      setState(result.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      <SiteHeader />
      <main
        id="main-content"
        style={{
          maxWidth: 620,
          minHeight: "65vh",
          margin: "auto",
          padding: "4rem 1.5rem",
          color: "#fff",
          overflowWrap: "anywhere",
        }}
      >
        <h1 style={{ fontSize: "2rem", marginBottom: 24 }}>
          {kontoTitle[locale]}
        </h1>
        {!enabled ? (
          <p>{t.soon}</p>
        ) : account ? (
          <>
            <p>{account.email}</p>
            <h2 style={{ margin: "2rem 0 1rem" }}>{t.orders}</h2>
            {!account.orders.length && <p>{t.empty}</p>}
            <ul style={{ listStyle: "none", padding: 0 }}>
              {account.orders.map((order) => (
                <li
                  key={order.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 16,
                    padding: "16px 0",
                    borderTop: "1px solid #444",
                  }}
                >
                  <span>#{order.id}</span>
                  <strong style={{ color: "#dfbf62" }}>
                    {t.status[order.status] ?? order.status}
                  </strong>
                </li>
              ))}
            </ul>
            <form
              method="post"
              action="/api/konto/abmelden"
              style={{
                marginTop: 32,
                display: "flex",
                gap: 24,
                flexWrap: "wrap",
              }}
            >
              <button style={button}>{t.logout}</button>
              <button
                name="delete"
                value="yes"
                style={{
                  color: "#ffb5ad",
                  background: "transparent",
                  cursor: "pointer",
                }}
                onClick={(event) => {
                  if (!window.confirm(t.confirm)) event.preventDefault();
                }}
              >
                {t.remove}
              </button>
            </form>
          </>
        ) : token ? (
          <form
            method="post"
            action="/api/konto/anmelden"
            style={{ display: "grid", gap: 16 }}
          >
            {/* Bestätigen per Knopf: Mail-Scanner öffnen nur den Link und verbrauchen ihn so nicht */}
            <input type="hidden" name="token" value={token} />
            <button style={button}>{t.confirmLogin}</button>
          </form>
        ) : (
          <form onSubmit={send} style={{ display: "grid", gap: 16 }}>
            {invalid && state === "idle" && <p role="alert">{t.invalid}</p>}
            <label htmlFor="email">{t.email}</label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              style={{
                padding: 14,
                fontSize: 16,
                background: "#181818",
                color: "#fff",
                border: "1px solid #777",
                borderRadius: 8,
              }}
            />
            <button disabled={state === "busy"} style={button}>
              {t.send}
            </button>
            <p role="status">
              {state === "sent" ? t.sent : state === "error" ? t.error : ""}
            </p>
          </form>
        )}
      </main>
    </>
  );
}
