"use client";
/* eslint-disable */

import Walze from "@/app/components/Walze";
import VertrauensLeiste from "@/app/components/VertrauensLeiste";
import { useState, useEffect } from "react";
import { MAX_SHOP_QUANTITY, totalQuantity } from "@/lib/order-limits";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import { useLocale } from "@/app/components/LocaleProvider";
import { trackCheckoutStarted } from "@/lib/analytics";
import {
  SHIPPING_OPTIONS,
  COUNTRIES,
  DEFAULT_SHIPPING_ID,
  DEFAULT_COUNTRY,
  getShipping,
  type Country,
  etaText,
} from "@/lib/shipping";
import {
  calcUnitPriceForProduct,
  calcMerchandiseTotal,
  isBundleEligible,
  PRICE_BUNDLE_ESSENTIAL,
  type MerchandiseItem,
} from "@/lib/pricing";
import { formatEuro } from "@/lib/format-price";

interface CartItem {
  id: string;
  name: string;
  price: number;
  size: string;
  fit?: string;
  color?: string;
  quantity: number;
  designId?: string;
  pages?: number;
}

function DesignThumb({ designId }: { designId?: string }) {
  const { t } = useLocale();
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!designId) return;
    // Kundenansicht (Produkt mit Motiv) statt A4-Druckblatt; Rückseite, wenn vorn leer
    fetch(`/api/designs?id=${encodeURIComponent(designId)}&nur=vorschau`)
      .then((r) => r.json())
      .then((data) => {
        const d = data.design;
        const bild = d?.front_preview || d?.back_preview;
        if (bild) {
          setSrc(bild);
          return;
        }
        // ältere Designs ohne Kundenansicht: Druckblatt wie bisher
        return fetch(`/api/designs?id=${encodeURIComponent(designId)}`)
          .then((r) => r.json())
          .then((voll) => {
            const b = voll.design?.front_image || voll.design?.back_image;
            if (b) setSrc(b);
          });
      })
      .catch(() => {});
  }, [designId]);

  const baseStyle: React.CSSProperties = {
    width: 48,
    height: 64,
    borderRadius: 8,
    border: "1px solid var(--plt-border-mid)",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };

  if (!designId)
    return (
      <div
        style={{
          ...baseStyle,
          background: "var(--plt-surface-raised)",
          color: "var(--plt-text-ghost)",
          fontSize: "1.1rem",
        }}
      >
        🎨
      </div>
    );
  if (!src)
    return (
      <div style={{ ...baseStyle, background: "var(--plt-surface-raised)" }} />
    );
  return (
    <img
      src={src}
      alt={t.cart.designPreviewAlt}
      style={{
        ...baseStyle,
        objectFit: "cover",
        background: "var(--plt-surface-raised)",
      }}
    />
  );
}

export default function CartPage() {
  const { t, locale } = useLocale();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    // Rückkehr nach abgebrochener Stripe-Zahlung: Hinweis statt stiller Startseite
    const params = new URLSearchParams(window.location.search);
    if (params.get("payment") === "cancel") {
      setCancelled(true);
      window.history.replaceState({}, "", "/cart");
    }
  }, []);
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [shipId, setShipId] = useState<string>(DEFAULT_SHIPPING_ID);

  useEffect(() => {
    try {
      const raw: CartItem[] = JSON.parse(
        localStorage.getItem("on_me_honey_b_cart") || "[]",
      );
      const valid = raw.filter((i) => i.designId);
      const removed = raw.length - valid.length;
      if (removed > 0) {
        localStorage.setItem("on_me_honey_b_cart", JSON.stringify(valid));
        setError(t.cart.purgedNotice(removed));
        setTimeout(() => setError(""), 6000);
      }
      setItems(valid);
    } catch {
      setItems([]);
    }
  }, []);

  const remove = (index: number) => {
    const updated = items.filter((_, i) => i !== index);
    setItems(updated);
    localStorage.setItem("on_me_honey_b_cart", JSON.stringify(updated));
  };

  const updateQty = (index: number, delta: number) => {
    const updated = items.map((item, i) => {
      if (i !== index) return item;
      const others = items.reduce(
        (n, it, j) => (j === index ? n : n + it.quantity),
        0,
      );
      const qty = Math.max(
        1,
        Math.min(9, MAX_SHOP_QUANTITY - others, item.quantity + delta),
      );
      return { ...item, quantity: qty };
    });
    setItems(updated);
    localStorage.setItem("on_me_honey_b_cart", JSON.stringify(updated));
  };

  const qtyTotal = totalQuantity(items);
  const overLimit = qtyTotal > MAX_SHOP_QUANTITY;
  const bulkText =
    locale === "ro"
      ? `Peste ${MAX_SHOP_QUANTITY} de bucăți producem la cerere, cu ofertă individuală și termen fix.`
      : locale === "en"
        ? `For more than ${MAX_SHOP_QUANTITY} pieces we make an individual offer with a fixed date.`
        : `Mehr als ${MAX_SHOP_QUANTITY} Stück fertigen wir auf Anfrage – mit individuellem Angebot und festem Termin.`;
  const bulkLink =
    locale === "ro"
      ? "Formular de cerere →"
      : locale === "en"
        ? "Request form →"
        : "Zum Anfrageformular →";
  const payVideo =
    locale === "ro"
      ? "▶ Cum funcționează plata? Video (1,5 min)"
      : locale === "en"
        ? "▶ How does payment work? Video (1.5 min)"
        : "▶ Wie läuft die Bezahlung ab? Video (1,5 Min.)";

  const merchItems: MerchandiseItem[] = items.map((i) => ({
    productId: i.id,
    pages: i.pages || 1,
    qty: i.quantity,
  }));
  const bundleEligible = isBundleEligible(merchItems);
  const naiveTotal = calcMerchandiseTotal(merchItems, false);
  const subtotal = bundleEligible
    ? calcMerchandiseTotal(merchItems, true)
    : naiveTotal;
  const bundleSavings = bundleEligible
    ? +(naiveTotal - subtotal).toFixed(2)
    : 0;
  const shipping = items.length > 0 ? getShipping(shipId, country) : 0;
  const total = subtotal + shipping;
  const missingDesign = items.some((i) => !i.designId);
  const selectedOption =
    SHIPPING_OPTIONS.find((o) => o.id === shipId) ?? SHIPPING_OPTIONS[0];

  const checkout = async () => {
    if (items.length === 0 || missingDesign) return;
    setLoading(true);
    setError("");
    trackCheckoutStarted(
      total,
      items.map((i) => ({ id: i.id, name: i.name, price: i.price })),
    );
    const checkoutCart = localStorage.getItem("on_me_honey_b_cart");
    let redirecting = false;
    try {
      const res = await fetch("/api/payments/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: "card",
          locale,
          reference: `CART-${Date.now()}`,
          shippingId: shipId,
          shipping,
          total,
          country,
          shippingMethod:
            SHIPPING_OPTIONS.find((o) => o.id === shipId)?.carrier || "DHL",
          applyBundle: bundleEligible,
          items: items.map((i) => ({
            productId: i.id,
            name: i.name,
            size: i.size,
            color: i.color,
            price: i.price,
            quantity: i.quantity,
            designId: i.designId,
          })),
        }),
      });
      const data = await res.json();
      if (data.redirectUrl) {
        if (typeof data.sessionId === "string") {
          sessionStorage.setItem(
            "plt_pending_purchase",
            JSON.stringify({
              sessionId: data.sessionId,
              cart: checkoutCart,
            }),
          );
        }
        redirecting = true; // Button bleibt gesperrt, kein zweiter Checkout per Doppelklick
        window.location.href = data.redirectUrl;
      } else {
        setError(
          data.code === "cart_too_large"
            ? t.errors.cartTooLarge
            : data.code === "bulk_inquiry_required"
              ? bulkText
              : // Produkt per Admin ausgeschaltet: Servermeldung nennt den Artikel
                data.code === "produkt_ausgeschaltet" &&
                  typeof data.error === "string"
                ? data.error
                : t.errors.checkout,
        );
      }
    } catch {
      setError(t.errors.connection);
    } finally {
      if (!redirecting) setLoading(false);
    }
  };

  return (
    <div
      className="arena-seite"
      style={{
        minHeight: "100vh",

        color: "var(--plt-text)",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <SiteHeader />
      <span id="main-content" tabIndex={-1} />

      <div
        style={{
          maxWidth: "700px",
          margin: "0 auto",
          padding: "2rem 2rem 6rem",
        }}
      >
        <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "2rem" }}>
          {t.cart.title}
        </h1>
        {cancelled && (
          <p
            role="status"
            style={{
              background: "var(--plt-surface-raised)",
              border: "1px solid rgba(212,175,55,0.4)",
              color: "var(--plt-text-secondary)",
              padding: "0.85rem 1rem",
              borderRadius: "10px",
              marginBottom: "1.5rem",
            }}
          >
            {t.cart.paymentCancelled}
          </p>
        )}

        {items.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "4rem",
              color: "var(--plt-text-muted)",
            }}
          >
            <p style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>
              {t.cart.empty}
            </p>
            <Link
              href="/product/1"
              style={{ color: "var(--plt-text)", fontSize: "0.875rem" }}
            >
              {t.cart.back}
            </Link>
          </div>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                marginBottom: "2rem",
              }}
            >
              {items.map((item, i) => (
                <div
                  key={i}
                  className="plt-card"
                  style={{
                    padding: "1.25rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.75rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "1rem",
                      alignItems: "center",
                    }}
                  >
                    <DesignThumb designId={item.designId} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
                        {item.name}
                      </p>
                      <p
                        style={{
                          color: "var(--plt-text-muted)",
                          fontSize: "0.8rem",
                        }}
                      >
                        {t.product.size}: {item.size}
                        {item.color
                          ? " | " + t.product.color + ": " + item.color
                          : ""}{" "}
                        | {item.fit || t.product.unisex}
                      </p>
                      <p
                        style={{
                          color: "var(--plt-text-muted)",
                          fontSize: "0.72rem",
                          marginTop: "0.2rem",
                        }}
                      >
                        {formatEuro(
                          calcUnitPriceForProduct(item.id, item.pages || 1),
                          locale,
                        )}
                        {item.pages
                          ? ` · ${t.cart.printedSides(item.pages)}`
                          : ""}{" "}
                        {t.cart.perItem}
                      </p>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        gap: "0.4rem",
                        flexShrink: 0,
                      }}
                    >
                      <p style={{ fontWeight: 700, margin: 0 }}>
                        {formatEuro(
                          calcUnitPriceForProduct(item.id, item.pages || 1) *
                            item.quantity,
                          locale,
                        )}
                      </p>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.4rem",
                        }}
                      >
                        <button
                          onClick={() => updateQty(i, -1)}
                          disabled={item.quantity <= 1}
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: "6px",
                            border: "1px solid var(--plt-border-mid)",
                            background: "var(--plt-surface-raised)",
                            color:
                              item.quantity <= 1
                                ? "var(--plt-text-ghost)"
                                : "var(--plt-text)",
                            cursor:
                              item.quantity <= 1 ? "not-allowed" : "pointer",
                            fontSize: "1rem",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          −
                        </button>
                        <span
                          style={{
                            minWidth: "1.2rem",
                            textAlign: "center",
                            fontSize: "0.875rem",
                            fontWeight: 600,
                          }}
                        >
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQty(i, +1)}
                          disabled={
                            item.quantity >= 9 || qtyTotal >= MAX_SHOP_QUANTITY
                          }
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: "6px",
                            border: "1px solid var(--plt-border-mid)",
                            background: "var(--plt-surface-raised)",
                            color:
                              item.quantity >= 9 ||
                              qtyTotal >= MAX_SHOP_QUANTITY
                                ? "var(--plt-text-ghost)"
                                : "var(--plt-text)",
                            cursor:
                              item.quantity >= 9 ||
                              qtyTotal >= MAX_SHOP_QUANTITY
                                ? "not-allowed"
                                : "pointer",
                            fontSize: "1rem",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          +
                        </button>
                        <button
                          onClick={() => remove(i)}
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--plt-text-ghost)",
                            cursor: "pointer",
                            fontSize: "1.1rem",
                            padding: "0 0.1rem",
                          }}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <a
                      href={`/product/${item.id}?size=${encodeURIComponent(item.size)}&edit=${encodeURIComponent(item.designId || "1")}`}
                      style={{
                        color: "var(--plt-text-muted)",
                        fontSize: "0.72rem",
                        textDecoration: "none",
                        borderBottom: "1px solid var(--plt-border-mid)",
                      }}
                    >
                      {t.cart.editDesign}
                    </a>
                  </div>
                  {!item.designId && (
                    <div
                      style={{
                        background: "rgba(239,68,68,0.1)",
                        border: "1px solid rgba(239,68,68,0.3)",
                        borderRadius: "8px",
                        padding: "0.6rem 0.85rem",
                        fontSize: "0.78rem",
                        color: "#fca5a5",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "0.5rem",
                      }}
                    >
                      <span>{t.cart.noDesignItem}</span>
                      <a
                        href={`/product/${item.id}?size=${encodeURIComponent(item.size)}&edit=${encodeURIComponent(item.designId || "1")}`}
                        style={{
                          color: "var(--plt-brand)",
                          fontWeight: 700,
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {t.cart.addDesignLink}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* VERSAND-AUSWAHL */}
            <div
              style={{
                borderTop: "1px solid var(--plt-border-subtle)",
                paddingTop: "1.5rem",
                marginBottom: "1.5rem",
              }}
            >
              <p
                style={{
                  fontSize: "0.8rem",
                  color: "var(--plt-text-muted)",
                  marginBottom: "0.6rem",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                {t.cart.deliveryCountry}
              </p>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  marginBottom: "1.25rem",
                  flexWrap: "wrap",
                }}
              >
                {COUNTRIES.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => setCountry(c.code)}
                    style={{
                      padding: "0.55rem 1.1rem",
                      borderRadius: "8px",
                      cursor: "pointer",
                      fontSize: "0.875rem",
                      fontWeight: 600,
                      background:
                        country === c.code
                          ? "var(--plt-brand)"
                          : "var(--plt-surface)",
                      // dunkle Schrift auf Gold (Weiß hatte nur 2,1:1 Kontrast)
                      color:
                        country === c.code
                          ? "var(--plt-bg)"
                          : "var(--plt-text-muted)",
                      border:
                        country === c.code
                          ? "1px solid var(--plt-brand)"
                          : "1px solid var(--plt-border-mid)",
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <p
                style={{
                  fontSize: "0.8rem",
                  color: "var(--plt-text-muted)",
                  marginBottom: "0.6rem",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                {t.cart.shippingService}
              </p>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.5rem",
                }}
              >
                {SHIPPING_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => setShipId(o.id)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "0.8rem 1rem",
                      borderRadius: "10px",
                      cursor: "pointer",
                      fontSize: "0.9rem",
                      textAlign: "left",
                      background:
                        shipId === o.id
                          ? "rgba(212, 175, 55, 0.12)"
                          : "var(--plt-surface)",
                      color: "var(--plt-text)",
                      border:
                        shipId === o.id
                          ? "2px solid var(--plt-brand)"
                          : "1px solid var(--plt-border-mid)",
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>
                      {o.carrier}
                      <span
                        style={{
                          color: "var(--plt-text-muted)",
                          fontWeight: 400,
                          fontSize: "0.78rem",
                          marginLeft: "0.5rem",
                        }}
                      >
                        {etaText(o.eta[country], locale)}
                      </span>
                    </span>
                    <span style={{ fontWeight: 700 }}>
                      {formatEuro(o.price[country], locale)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                borderTop: "1px solid var(--plt-border-subtle)",
                paddingTop: "1.5rem",
                marginBottom: "2rem",
              }}
            >
              {bundleEligible && bundleSavings > 0 && (
                <div
                  style={{
                    background: "rgba(74,222,128,0.1)",
                    border: "1px solid rgba(74,222,128,0.3)",
                    borderRadius: "10px",
                    padding: "0.7rem 1rem",
                    marginBottom: "1rem",
                    fontSize: "0.82rem",
                    color: "#4ade80",
                    fontWeight: 600,
                  }}
                >
                  {t.cart.bundleApplied(
                    formatEuro(PRICE_BUNDLE_ESSENTIAL, locale),
                    formatEuro(bundleSavings, locale),
                  )}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "0.5rem",
                  color: "var(--plt-text-muted)",
                }}
              >
                <span>{t.cart.subtotal}</span>
                <span>{formatEuro(subtotal, locale)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "1rem",
                  color: "var(--plt-text-muted)",
                }}
              >
                <span>{t.cart.shipping}</span>
                <span>{formatEuro(shipping, locale)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 800,
                  fontSize: "1.25rem",
                }}
              >
                <span>{t.cart.total}</span>
                <span>{formatEuro(total, locale)}</span>
              </div>
              {items.length > 0 && (
                <p
                  style={{
                    color: "#4ade80",
                    fontSize: "0.72rem",
                    marginTop: "0.4rem",
                    fontWeight: 600,
                  }}
                >
                  {t.cart.deliveryEta(
                    etaText(selectedOption.eta[country], locale),
                    selectedOption.carrier,
                  )}
                </p>
              )}
              <p
                style={{
                  color: "var(--plt-text-ghost)",
                  fontSize: "0.7rem",
                  marginTop: "0.4rem",
                  lineHeight: 1.4,
                }}
              >
                {t.cart.vatNote}
              </p>
            </div>

            {missingDesign && (
              <div
                style={{
                  background: "rgba(239,68,68,0.1)",
                  border: "1px solid rgba(239,68,68,0.3)",
                  borderRadius: "10px",
                  padding: "0.75rem 1rem",
                  marginBottom: "1rem",
                  fontSize: "0.82rem",
                  color: "#fca5a5",
                }}
              >
                {t.cart.needDesign}
              </div>
            )}
            {error && (
              <p
                style={{
                  color: "#f87171",
                  marginBottom: "1rem",
                  fontSize: "0.875rem",
                }}
              >
                {error}
              </p>
            )}

            {(overLimit || qtyTotal >= MAX_SHOP_QUANTITY) && (
              <p
                data-testid="bulk-hint"
                style={{
                  background: "rgba(212,175,55,0.08)",
                  border: "1px solid rgba(212,175,55,0.35)",
                  borderRadius: "10px",
                  padding: "0.75rem 1rem",
                  marginBottom: "1rem",
                  fontSize: "0.85rem",
                  color: "var(--plt-text-secondary)",
                  lineHeight: 1.5,
                }}
              >
                {bulkText}{" "}
                <a
                  href="/grossbestellung"
                  style={{ color: "var(--plt-brand)", fontWeight: 700 }}
                >
                  {bulkLink}
                </a>
              </p>
            )}
            <button
              type="button"
              onClick={checkout}
              disabled={loading || missingDesign || overLimit}
              className="plt-btn-primary"
              style={{
                width: "100%",
                padding: "1.1rem",
                fontSize: "1rem",
                opacity: missingDesign ? 0.4 : 1,
                cursor: missingDesign ? "not-allowed" : "pointer",
              }}
            >
              <Walze>
                {loading
                  ? t.cart.redirecting
                  : `${t.cart.checkout} — ${formatEuro(total, locale)}`}
              </Walze>
            </button>
            <VertrauensLeiste punkte={t.trust} />
            <p
              style={{
                color: "var(--plt-text-muted)",
                fontSize: "0.72rem",
                textAlign: "center",
                marginTop: "0.6rem",
                lineHeight: 1.5,
              }}
            >
              {t.shop.legal}
            </p>

            <p
              style={{
                textAlign: "center",
                color: "var(--plt-text-muted)",
                fontSize: "0.75rem",
                marginTop: "1rem",
              }}
            >
              {t.cart.securePayment}
            </p>
            <p style={{ textAlign: "center", margin: "0.4rem 0 0" }}>
              <a
                href="/so-gehts#video-bezahlen"
                style={{ color: "var(--plt-brand)", fontSize: "0.8rem" }}
              >
                {payVideo}
              </a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
