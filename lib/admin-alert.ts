import type { Order } from "./types";
import { orderMissingDesign } from "./order-review";
import { emailFrom } from "@/lib/email-from";
import { readEmailDelivery } from "@/lib/email-delivery";

/** true nur, wenn Resend den Versand bestätigt hat (HTTP 2xx). */
export async function notifyAdminWebhookError(
  sessionId: string,
  error: unknown,
): Promise<boolean> {
  const adminEmail = process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;
  const msg = error instanceof Error ? error.message : String(error);
  if (!adminEmail || !apiKey) {
    console.error(
      "[webhook-alert] Order nicht erstellt — kein Alert möglich:",
      sessionId,
      msg,
    );
    return false;
  }
  const subject = `🚨 ON ME HONEY B Webhook-Fehler — Session ${sessionId}`;
  const html = `
    <div style="background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif;padding:40px 20px;max-width:600px;margin:0 auto">
      <h1 style="font-size:20px;color:#f87171;margin-bottom:16px">⚠ Webhook-Fehler — Order nicht erstellt</h1>
      <p style="color:#aaa;line-height:1.6">Stripe-Session: <strong>${sessionId}</strong><br/>Fehler: ${msg}</p>
      <p style="color:#aaa;margin-top:16px">Bitte die Order manuell im Stripe-Dashboard prüfen und ggf. anlegen.</p>
      <p style="margin-top:20px"><a href="https://dashboard.stripe.com/payments" style="color:#D4AF37">Stripe Dashboard</a></p>
    </div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom(),
        to: adminEmail,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      // Nur Status loggen — Antworttext kann Empfängerdaten enthalten.
      console.error(
        "[webhook-alert] Resend hat den Alert abgelehnt:",
        res.status,
        sessionId,
      );
      return false;
    }
    return true;
  } catch (e) {
    console.error(
      "[webhook-alert] Alert-Versand fehlgeschlagen:",
      e instanceof Error ? e.message : e,
    );
    return false;
  }
}

/** true nur, wenn /api/email `sent:true` meldet (Provider hat angenommen). */
export async function notifyAdminOrderIssue(
  order: Order,
  reason: "missing_design" | "on_hold",
): Promise<boolean> {
  const adminEmail = process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    console.warn(
      "[admin-alert] ADMIN_ALERT_EMAIL nicht gesetzt — Alert nur geloggt:",
      order.id,
      reason,
    );
    return false;
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://on-me-honey-b.vercel.app";

  try {
    const response = await fetch(`${siteUrl}/api/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-key": process.env.INTERNAL_API_KEY || "",
      },
      body: JSON.stringify({
        type: "admin_alert",
        orderId: order.id,
        email: adminEmail,
        total: order.amountTotal,
        items: order.items || [],
        locale: "de",
        reason,
        missingDesign: orderMissingDesign(order),
      }),
    });
    // /api/email antwortet auch bei Providerfehlern mit 200 + sent:false — nur sent:true zählt.
    const delivery = await readEmailDelivery(response);
    if (!delivery.accepted) {
      console.error(
        "[admin-alert] Versand NICHT bestätigt:",
        order.id,
        delivery.reason,
        delivery.status,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      "[admin-alert] Versand fehlgeschlagen:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}
