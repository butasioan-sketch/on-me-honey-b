"use client";

import Link from "next/link";
/* eslint-disable */

import { useEffect, useState } from "react";
import { trackPurchase } from "@/lib/analytics";
import Bestellbild from "@/app/components/Bestellbild";

const SHARE_TEXT: Record<
  string,
  {
    title: string;
    text: string;
    banner: string;
    processing: string;
    delayed: string;
    asyncPending: string;
    pending: string;
    share: string;
    copied: string;
  }
> = {
  de: {
    title: "Mein neues ON ME Piece",
    text: "Gerade bestellt — mein Motiv auf Performance-Polyester. On me. In your head.",
    banner: "✓ Zahlung erfolgreich!",
    processing: "✓ Zahlung bestätigt – dein Auftrag wird verarbeitet.",
    delayed:
      "✓ Zahlung bestätigt. Die Auftragsbestätigung dauert länger als üblich – du erhältst sie per E-Mail. Bitte nicht erneut bezahlen.",
    pending:
      "Die Zahlung ist noch nicht bestätigt. Dein Warenkorb bleibt erhalten.",
    asyncPending:
      "Deine Zahlung (z. B. Lastschrift) wird von der Bank bearbeitet. Bitte nicht erneut bezahlen – du erhältst eine E-Mail, sobald sie bestätigt ist.",
    share: "Teilen",
    copied: "Link kopiert!",
  },
  ro: {
    title: "Noul meu ON ME",
    text: "Tocmai am comandat — motivul meu pe poliester premium. On me. In your head.",
    banner: "✓ Plată reușită!",
    processing: "✓ Plată confirmată – comanda ta este în procesare.",
    delayed:
      "✓ Plată confirmată. Confirmarea comenzii durează mai mult decât de obicei – o vei primi pe e-mail. Te rugăm să nu plătești din nou.",
    pending: "Plata nu a fost încă confirmată. Coșul tău rămâne salvat.",
    asyncPending:
      "Plata ta (de ex. debit direct) este procesată de bancă. Te rugăm să nu plătești din nou – vei primi un e-mail după confirmare.",
    share: "Distribuie",
    copied: "Link copiat!",
  },
  en: {
    title: "My new ON ME piece",
    text: "Just ordered — my design on performance polyester. On me. In your head.",
    banner: "✓ Payment successful!",
    processing: "✓ Payment confirmed – your order is being processed.",
    delayed:
      "✓ Payment confirmed. Order confirmation is taking longer than usual – you will receive it by email. Please do not pay again.",
    pending: "Payment is awaiting confirmation. Your cart is still saved.",
    asyncPending:
      "Your payment (e.g. direct debit) is being processed by your bank. Please do not pay again – you will receive an email once it is confirmed.",
    share: "Share",
    copied: "Link copied!",
  },
};

const MAX_ORDER_CHECKS = 20;

export default function PaymentSuccessBanner() {
  const [status, setStatus] = useState<
    "paid" | "processing" | "delayed" | "asyncPending" | "pending" | null
  >(null);
  const [copied, setCopied] = useState(false);
  const [locale, setLocale] = useState("de");
  // Bestellbild bleibt offen, auch wenn der Banner nach 15 s verschwindet
  const [bestellbildSession, setBestellbildSession] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (params.get("payment") !== "success" || !sessionId) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const storedLocale = localStorage.getItem("on_me_honey_b_locale") || "de";
    setLocale(storedLocale);

    async function checkPayment(verifiedSessionId: string) {
      try {
        const query = new URLSearchParams({ session_id: verifiedSessionId });
        const response = await fetch(`/api/payments/checkout-status?${query}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = response.ok ? await response.json() : null;
        if (controller.signal.aborted) return;
        // A failed poll after Stripe confirmed payment keeps "processing".
        if (result === null && attempts > 0) return retryOrderCheck();
        if (result?.paid !== true) {
          // Lastschrift in Bearbeitung: klarer Hinweis statt „nicht bestätigt“ (verhindert Doppelzahlung)
          setStatus(
            result?.paymentProcessing === true ? "asyncPending" : "pending",
          );
          return;
        }
        if (result.orderSaved !== true) {
          // Paid at Stripe, but the webhook has not stored the order yet.
          setStatus("processing");
          return retryOrderCheck();
        }
        setStatus("paid");
        setBestellbildSession(verifiedSessionId);
        window.history.replaceState({}, "", "/");
        const pendingPurchase = JSON.parse(
          sessionStorage.getItem("plt_pending_purchase") ?? "null",
        );
        if (pendingPurchase?.sessionId === verifiedSessionId) {
          sessionStorage.removeItem("plt_pending_purchase");
          if (
            pendingPurchase.cart === localStorage.getItem("on_me_honey_b_cart")
          ) {
            localStorage.removeItem("on_me_honey_b_cart");
            window.dispatchEvent(new Event("cart-updated"));
          }
          if (result.amount > 0) trackPurchase("unknown", result.amount, []);
        }
        timer = setTimeout(() => setStatus(null), 15000);
      } catch {
        if (controller.signal.aborted) return;
        if (attempts > 0) retryOrderCheck();
        else setStatus("pending");
      }
    }
    function retryOrderCheck() {
      if (++attempts < MAX_ORDER_CHECKS) {
        timer = setTimeout(() => void checkPayment(sessionId!), 3000);
      } else {
        // Paid at Stripe but no stored order after all checks: tell the customer what happens next.
        setStatus("delayed");
      }
    }
    // Erste Prüfung kurz verzögert: Next.js 16.5 hängt die Seite nach dem Laden einmal neu ein.
    // Ohne Verzögerung lief die erste Anfrage doppelt (abgebrochene + neue), 14.12.2026.
    timer = setTimeout(() => void checkPayment(sessionId), 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const bestellbild = bestellbildSession ? (
    <Bestellbild
      sessionId={bestellbildSession}
      locale={locale}
      onClose={() => setBestellbildSession(null)}
    />
  ) : null;

  if (!status) return bestellbild;

  const t = SHARE_TEXT[locale] || SHARE_TEXT.de;
  const siteUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://on-me-honey-b.vercel.app";

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: t.title, text: t.text, url: siteUrl });
      } catch {
        /* cancelled */
      }
    } else {
      await navigator.clipboard.writeText(siteUrl).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <>
      {bestellbild}
      <div
        style={{
          position: "fixed",
          top: "1.25rem",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 1000,
          background:
            status === "paid"
              ? "#15803d"
              : status === "processing" ||
                  status === "delayed" ||
                  status === "asyncPending"
                ? "#1d4ed8"
                : "#854d0e",
          color: "#fff",
          padding: "1rem 1.5rem",
          borderRadius: "14px",
          fontWeight: 700,
          fontSize: "0.9rem",
          boxShadow: "0 12px 36px rgba(22,163,74,0.4)",
          maxWidth: "90vw",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
          animation: "plt-fadeInUp 0.4s ease",
        }}
      >
        <span
          role={
            status === "delayed" || status === "asyncPending"
              ? "alert"
              : "status"
          }
        >
          {status === "paid"
            ? t.banner
            : status === "processing"
              ? t.processing
              : status === "delayed"
                ? t.delayed
                : status === "asyncPending"
                  ? t.asyncPending
                  : t.pending}
        </span>
        {status === "paid" && (
          <Link
            href="/konto"
            style={{
              fontSize: "0.8rem",
              fontWeight: 400,
              textDecoration: "underline",
            }}
          >
            {locale === "en"
              ? "View orders later in your account"
              : locale === "ro"
                ? "Vezi comenzile mai târziu în contul tău"
                : "Bestellungen später im Konto ansehen"}
          </Link>
        )}
        {status === "paid" && (
          <button
            onClick={handleShare}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "1px solid rgba(255,255,255,0.3)",
              borderRadius: "8px",
              color: "#fff",
              padding: "0.45rem 1rem",
              fontSize: "0.8rem",
              fontWeight: 700,
              cursor: "pointer",
              transition: "background 0.15s",
            }}
          >
            {copied ? t.copied : `${t.share} ↗`}
          </button>
        )}
      </div>
    </>
  );
}
