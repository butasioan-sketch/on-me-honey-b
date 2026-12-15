// Zahlungsarten der Stripe-Kasse – EINE Quelle für Checkout (app/api/payments/create-checkout)
// und Chat-Wissen (lib/chat-wissen.ts). Welche davon ein Kunde sieht, entscheidet Stripe je Gerät/Land.

export const CHECKOUT_PAYMENT_METHODS = [
  "card",
  "paypal",
  "klarna",
  "sepa_debit",
  "link",
] as const;

export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<CheckoutPaymentMethod, string> = {
  card: "Kredit-/Debitkarte (Apple Pay/Google Pay je nach Gerät)",
  paypal: "PayPal",
  klarna: "Klarna",
  sepa_debit: "SEPA-Lastschrift",
  link: "Link (Stripe)",
};
