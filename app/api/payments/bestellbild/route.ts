import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getDesignPreviews, getOrderByStripeSession } from "@/lib/db";
import { SESSION_ID_RE, ladeBestellbild } from "@/lib/bestellbild";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

// Bestellbild nach der Zahlung. Zugriff nur mit der Stripe-Session-ID des Käufers,
// serverseitig bei Stripe geprüft (gleiches Muster wie /api/payments/checkout-status).
// Keine Design- oder Bestell-ID aus der Anfrage wird je verwendet.
const KEIN_CACHE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const rl = checkRateLimit(`bb:${clientIp(request)}`, 20, 60_000);
  if (!rl.ok)
    return NextResponse.json(
      { error: "rate" },
      { status: 429, headers: KEIN_CACHE },
    );
  const id = new URL(request.url).searchParams.get("session_id") ?? "";
  if (!SESSION_ID_RE.test(id)) {
    return NextResponse.json(
      { error: "invalid" },
      { status: 400, headers: KEIN_CACHE },
    );
  }

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Checkout unavailable" },
      { status: 503, headers: KEIN_CACHE },
    );
  }
  const stripe = new Stripe(key);

  try {
    const ergebnis = await ladeBestellbild(id, {
      holeSession: async (sid) => {
        try {
          return await stripe.checkout.sessions.retrieve(sid);
        } catch (error) {
          if (
            error instanceof Stripe.errors.StripeInvalidRequestError &&
            error.code === "resource_missing"
          )
            return null;
          throw error;
        }
      },
      holeBestellung: getOrderByStripeSession,
      holeVorschauen: getDesignPreviews,
    });
    if (!ergebnis.ok) {
      return NextResponse.json(
        { error: ergebnis.fehler },
        { status: ergebnis.status, headers: KEIN_CACHE },
      );
    }
    return NextResponse.json(ergebnis.bild, { headers: KEIN_CACHE });
  } catch (error) {
    console.error(
      "[bestellbild] nicht ladbar:",
      error instanceof Error ? error.name : "unknown",
    );
    return NextResponse.json(
      { error: "unavailable" },
      { status: 502, headers: KEIN_CACHE },
    );
  }
}
