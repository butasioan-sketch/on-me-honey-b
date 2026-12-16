import { NextRequest, NextResponse } from "next/server";
import { emailFrom } from "@/lib/email-from";
import { hasValidInternalKey } from "@/lib/admin-auth";
import { baueBestellbildMail, type MailAnhang } from "@/lib/bestellbild";

const ABANDONED_TEXTS: Record<
  string,
  { subject: string; title: string; body: string; cta: string }
> = {
  de: {
    subject: "Dein Warenkorb wartet noch auf dich",
    title: "Du hast etwas vergessen?",
    body: "Dein Motiv liegt noch im Warenkorb. Hol es dir, solange der Vorrat reicht — jedes Piece wird einzeln für dich gefertigt.",
    cta: "Zum Warenkorb",
  },
  ro: {
    subject: "Coșul tău te așteaptă",
    title: "Ai uitat ceva?",
    body: "Motivul tău mai stă în coș. Finalizează comanda — fiecare piesă este creată special pentru tine.",
    cta: "Mergi la coș",
  },
  en: {
    subject: "Your cart is still waiting",
    title: "You left something behind?",
    body: "Your design is still in your cart. Complete your order — every piece is made to order, just for you.",
    cta: "Go to cart",
  },
};

const STATUS_TEXTS: Record<
  string,
  Record<string, { subject: string; title: string; body: string }>
> = {
  payment_failed: {
    de: {
      subject: "Deine Zahlung ist fehlgeschlagen",
      title: "Zahlung nicht erfolgreich",
      body: "Deine Zahlung (z. B. Lastschrift) wurde von der Bank nicht ausgeführt. Deine Bestellung wird deshalb nicht produziert. Du kannst sie im Shop erneut aufgeben – dein Motiv ist dort weiterhin gespeichert, falls du den Warenkorb nicht geleert hast.",
    },
    ro: {
      subject: "Plata ta a eșuat",
      title: "Plată nereușită",
      body: "Plata ta (de ex. debit direct) nu a fost executată de bancă. Comanda nu va fi produsă. O poți plasa din nou în magazin.",
    },
    en: {
      subject: "Your payment failed",
      title: "Payment unsuccessful",
      body: "Your payment (e.g. direct debit) was not completed by your bank, so your order will not be produced. You can place it again in the shop.",
    },
  },
  production: {
    de: {
      subject: "Deine Bestellung ist in Produktion",
      title: "Es geht los!",
      body: "Dein Shirt wird jetzt bedruckt. Wir melden uns, sobald es versendet wird.",
    },
    ro: {
      subject: "Comanda ta este în producție",
      title: "Am început!",
      body: "Tricoul tău este acum imprimat. Te anunțăm când va fi expediat.",
    },
    en: {
      subject: "Your order is in production",
      title: "Here we go!",
      body: "Your shirt is being printed now. We will let you know once it ships.",
    },
  },
  shipped: {
    de: {
      subject: "Deine Bestellung ist unterwegs",
      title: "Versendet!",
      body: "Dein Paket ist auf dem Weg zu dir. Den Status kannst du jederzeit verfolgen.",
    },
    ro: {
      subject: "Comanda ta este pe drum",
      title: "Expediat!",
      body: "Pachetul tău este în drum spre tine. Poți urmări statusul oricând.",
    },
    en: {
      subject: "Your order is on its way",
      title: "Shipped!",
      body: "Your package is on its way. You can track the status anytime.",
    },
  },
  delivered: {
    de: {
      subject: "Deine Bestellung wurde zugestellt",
      title: "Angekommen!",
      body: "Dein Shirt wurde zugestellt. Viel Freude damit — words are not just words.<br/><br/>Wie war deine Erfahrung? Deine Meinung hilft anderen.",
    },
    ro: {
      subject: "Comanda ta a fost livrată",
      title: "A ajuns!",
      body: "Tricoul tău a fost livrat. Bucură-te de el — words are not just words.<br/><br/>Cum a fost experiența ta? Părerea ta îi ajută pe alții.",
    },
    en: {
      subject: "Your order was delivered",
      title: "Delivered!",
      body: "Your shirt has been delivered. Enjoy it — words are not just words.<br/><br/>How was your experience? Your review helps others.",
    },
  },
};

function buildStatusHtml(
  title: string,
  body: string,
  orderId: string,
  isDelivered = false,
): string {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://on-me-honey-b.vercel.app";
  const reviewCta = isDelivered
    ? `
    <a href="${siteUrl}/bewertungen" style="display:inline-block;background:#D4AF37;color:#fff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:700;font-size:14px;margin-bottom:20px">
      Bewertung schreiben / Leave a review
    </a><br/>`
    : "";
  return `
  <div style="background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif;padding:40px 20px;max-width:600px;margin:0 auto">
    <p style="font-size:13px;letter-spacing:0.2em;color:#D4AF37;margin-bottom:8px;font-weight:700">ON ME HONEY B</p>
    <h1 style="font-size:22px;font-weight:900;margin-bottom:8px;letter-spacing:-0.02em">${title}</h1>
    <p style="color:#888;margin-bottom:28px;line-height:1.6">${body}</p>
    ${reviewCta}
    <div style="background:#111;border:1px solid #222;border-radius:12px;padding:16px 20px;margin-bottom:24px">
      <p style="color:#555;font-size:11px;margin:0 0 4px;letter-spacing:0.1em;text-transform:uppercase">Bestellnummer</p>
      <p style="color:#ccc;font-size:14px;font-weight:600;margin:0">${orderId}</p>
    </div>
    <p style="color:#444;font-size:12px;line-height:1.6">
      <a href="${siteUrl}/tracking" style="color:#888;text-decoration:none">Sendungsverfolgung</a>
      &nbsp;·&nbsp;
      <a href="${siteUrl}/versand" style="color:#888;text-decoration:none">Kontakt</a>
    </p>
  </div>`;
}

function buildConfirmationEmail(
  d: OrderEmailData,
  designPreview: string,
  bestellbild: { html: string; attachments: MailAnhang[] } = {
    html: "",
    attachments: [],
  },
) {
  const SITE =
    process.env.NEXT_PUBLIC_SITE_URL || "https://on-me-honey-b.vercel.app";
  const templates: Record<
    string,
    { subject: string; title: string; intro: string; footer: string }
  > = {
    de: {
      subject: `ON ME HONEY B — Bestellbestätigung ${d.orderId}`,
      title: "Danke für deine Bestellung!",
      intro: "Deine Bestellung wurde erfolgreich aufgegeben.",
      footer: `Wir fertigen dein Stück jetzt in Handarbeit (3–5 Werktage), danach geht es in den Versand – spätestens 10 Werktage nach Zahlungseingang ist es bei dir. Vertragsgrundlage sind unsere AGB (${SITE}/agb). Personalisierte Ware ist vom Widerruf ausgeschlossen (§ 312g Abs. 2 Nr. 1 BGB); bei Produkt- oder Druckfehlern gilt die gesetzliche Gewährleistung, die Rücksendekosten tragen wir (${SITE}/versand).`,
    },
    ro: {
      subject: `ON ME HONEY B — Confirmare comandă ${d.orderId}`,
      title: "Mulțumim pentru comandă!",
      intro: "Comanda ta a fost plasată cu succes.",
      footer: `Producem manual articolul tău (3–5 zile lucrătoare), apoi îl expediem – livrare în max. 10 zile lucrătoare de la plată. Se aplică termenii noștri (${SITE}/agb). Produsele personalizate nu pot fi returnate prin retragere; pentru defecte de produs sau de imprimare se aplică garanția legală, costurile de retur le suportăm noi.`,
    },
    en: {
      subject: `ON ME HONEY B — Order Confirmation ${d.orderId}`,
      title: "Thank you for your order!",
      intro: "Your order has been placed successfully.",
      footer: `We now make your item by hand (3–5 working days) and then ship it – delivered no later than 10 working days after payment. Our terms apply (${SITE}/agb). Personalised goods are excluded from the right of withdrawal; for product or print defects the statutory warranty applies and we cover return costs.`,
    },
  };
  const t = templates[d.locale] || templates.de;
  // Bestellbild (Kundenblick vorne/hinten) als eingebettete Inline-Anhänge; ohne
  // gespeicherte Ansichten (Legacy/Löschfrist) bleibt die bisherige Motiv-Vorschau.
  return {
    subject: t.subject,
    html: buildHtml(
      t.title,
      t.intro,
      d,
      t.footer,
      bestellbild.html || designPreview,
    ),
    attachments: bestellbild.attachments,
  };
}

interface OrderEmailData {
  orderId: string;
  email: string;
  total: number;
  items: {
    name: string;
    size: string;
    quantity: number;
    price: number;
    designId?: string;
  }[];
  locale: string;
  designId?: string;
  designIds?: string;
  type?:
    | "confirmation"
    | "production"
    | "shipped"
    | "delivered"
    | "admin_alert"
    | "abandoned"
    | "payment_failed";
  reason?: "missing_design" | "on_hold";
  missingDesign?: boolean;
}

interface DesignRow {
  id: string;
  front_image?: string;
  back_image?: string;
  front_preview?: string | null;
  back_preview?: string | null;
}

async function fetchDesignImages(ids: string[]) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url || ids.length === 0) return [];
  try {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    const rows: DesignRow[] = [];
    for (const id of ids.slice(0, 3)) {
      const r = (await sql.query(
        "SELECT id, front_image, back_image, front_preview, back_preview FROM designs WHERE id=$1",
        [id],
      )) as Record<string, string>[];
      if (r[0]) rows.push(r[0] as unknown as DesignRow);
    }
    return rows;
  } catch {
    return [];
  }
}

const escapeHtml = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const SAFE_IMG = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const safeImg = (v?: string) => (v && SAFE_IMG.test(v) ? v : "");

const PREVIEW_TXT: Record<
  string,
  { motif: string; front: string; back: string }
> = {
  de: { motif: "Dein Motiv", front: "Vorne", back: "Hinten" },
  ro: { motif: "Motivul tău", front: "Față", back: "Spate" },
  en: { motif: "Your design", front: "Front", back: "Back" },
};

function buildDesignPreviewHtml(
  designs: { id: string; front_image?: string; back_image?: string }[],
  locale = "de",
): string {
  const L = PREVIEW_TXT[locale] || PREVIEW_TXT.de;
  if (!designs.length) return "";
  const blocks = designs
    .map((d) => {
      const imgs = [
        safeImg(d.front_image)
          ? `<div style="text-align:center"><p style="color:#8f8f8f;font-size:11px;margin:0 0 6px">${L.front}</p><img src="${safeImg(d.front_image)}" alt="${L.front}" style="max-width:200px;border-radius:8px;border:1px solid #333"/></div>`
          : "",
        safeImg(d.back_image)
          ? `<div style="text-align:center"><p style="color:#8f8f8f;font-size:11px;margin:0 0 6px">${L.back}</p><img src="${safeImg(d.back_image)}" alt="${L.back}" style="max-width:200px;border-radius:8px;border:1px solid #333"/></div>`
          : "",
      ]
        .filter(Boolean)
        .join("");
      if (!imgs) return "";
      return `<div style="margin-bottom:16px"><p style="color:#888;font-size:12px;margin-bottom:8px">${L.motif}</p><div style="display:flex;gap:16px;flex-wrap:wrap;justify-content:center">${imgs}</div></div>`;
    })
    .join("");
  if (!blocks) return "";
  return `<div style="background:#111;border:1px solid #222;border-radius:12px;padding:16px;margin-bottom:24px">${blocks}</div>`;
}

function buildHtml(
  title: string,
  intro: string,
  d: OrderEmailData,
  footer: string,
  designPreview = "",
): string {
  const lineSum = d.items.reduce(
    (sum, i) => sum + Number(i.price || 0) * Number(i.quantity || 0),
    0,
  );
  // Versand und Essential-Set-Vorteil sind in der Summe enthalten, aber keine eigene Artikelzeile:
  // als Ausgleichszeile zeigen, damit die Zeilen rechnerisch zur Summe passen.
  const diff = Math.round((Number(d.total || 0) - lineSum) * 100) / 100;
  const itemRows =
    d.items
      .map(
        (i) =>
          `<tr><td style="padding:8px 0;color:#888">${escapeHtml(i.quantity)}× ${escapeHtml(i.name)} (${escapeHtml(i.size)})</td><td style="padding:8px 0;text-align:right">€${(Number(i.price) * Number(i.quantity)).toFixed(2)}</td></tr>`,
      )
      .join("") +
    (diff !== 0 && d.items.length
      ? `<tr><td style="padding:8px 0;color:#888">Versand / Set-Vorteil</td><td style="padding:8px 0;text-align:right">${diff > 0 ? "" : "−"}€${Math.abs(diff).toFixed(2)}</td></tr>`
      : "");

  return `
  <div style="background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif;padding:40px 20px;max-width:600px;margin:0 auto">
    <h1 style="font-size:24px;letter-spacing:0.15em;margin-bottom:32px">ON ME HONEY B</h1>
    <h2 style="font-size:20px;margin-bottom:8px">${title}</h2>
    <p style="color:#888;margin-bottom:24px">${intro}</p>
    ${designPreview}
    <div style="background:#111;border:1px solid #222;border-radius:12px;padding:20px;margin-bottom:24px">
      <p style="color:#555;font-size:12px;margin-bottom:12px">Order ${d.orderId}</p>
      <table style="width:100%;border-collapse:collapse">${itemRows}</table>
      <div style="border-top:1px solid #222;margin-top:12px;padding-top:12px">
        <table style="width:100%;border-collapse:collapse">
          <tr>
            <td><strong>Total</strong></td>
            <td style="text-align:right"><strong>€ ${d.total.toFixed(2)}</strong></td>
          </tr>
        </table>
      </div>
    </div>
    <p style="color:#555;font-size:13px">${footer}</p>
  </div>`;
}

export async function POST(request: NextRequest) {
  // SECURITY: Only internal services can send emails (zeitkonstant, fail-closed ohne INTERNAL_API_KEY)
  if (!hasValidInternalKey(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data: OrderEmailData = await request.json();
    const apiKey = process.env.RESEND_API_KEY;

    const designIds = Array.from(
      new Set(
        [
          data.designId,
          ...(data.designIds?.split(",").filter(Boolean) || []),
          ...(data.items?.map((i) => i.designId).filter(Boolean) || []),
        ].filter(Boolean),
      ),
    ) as string[];

    const designs = await fetchDesignImages(designIds);
    const designPreview = buildDesignPreviewHtml(designs, data.locale);

    if (data.type === "admin_alert") {
      const reason =
        data.reason === "on_hold"
          ? "Manuell auf On Hold gesetzt"
          : "Kein Motiv (designId) hinterlegt";
      const template = {
        subject: `⚠ ON ME Admin — Bestellung ${data.orderId} prüfen`,
        html: `
        <div style="background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif;padding:40px 20px;max-width:600px;margin:0 auto">
          <h1 style="font-size:20px;color:#f97316;margin-bottom:16px">Bestellung benötigt Prüfung</h1>
          <p style="color:#aaa;line-height:1.6"><strong>${data.orderId}</strong><br/>Grund: ${reason}<br/>Betrag: €${Number(data.total || 0).toFixed(2)}</p>
          <p style="margin-top:20px"><a href="https://on-me-honey-b.vercel.app/admin/print/${data.orderId}" style="color:#D4AF37">Druckauftrag öffnen</a> ·
          <a href="https://on-me-honey-b.vercel.app/admin/orders" style="color:#D4AF37;margin-left:12px">Admin Orders</a></p>
        </div>`,
      };
      if (!apiKey) {
        console.log("Admin-Alert (Demo):", template.subject);
        return NextResponse.json({
          sent: false,
          demo: true,
          subject: template.subject,
        });
      }
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom(),
          to: data.email,
          subject: template.subject,
          html: template.html,
        }),
      });
      return NextResponse.json({ sent: res.ok });
    }

    if (data.type === "abandoned") {
      const t = ABANDONED_TEXTS[data.locale] || ABANDONED_TEXTS.de;
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL || "https://on-me-honey-b.vercel.app";
      const html = `
      <div style="background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif;padding:40px 20px;max-width:600px;margin:0 auto">
        <p style="font-size:13px;letter-spacing:0.2em;color:#D4AF37;margin-bottom:8px;font-weight:700">ON ME HONEY B</p>
        <h1 style="font-size:22px;font-weight:900;margin-bottom:12px;letter-spacing:-0.02em">${t.title}</h1>
        <p style="color:#888;margin-bottom:28px;line-height:1.6">${t.body}</p>
        <a href="${siteUrl}/cart" style="display:inline-block;background:#D4AF37;color:#fff;text-decoration:none;padding:14px 28px;border-radius:10px;font-weight:700;font-size:14px;margin-bottom:24px">
          ${t.cta} →
        </a>
        <p style="color:#444;font-size:12px;line-height:1.6;margin-top:24px">
          <a href="${siteUrl}/versand" style="color:#888;text-decoration:none">Kontakt</a>
        </p>
      </div>`;
      const subject = `ON ME HONEY B — ${t.subject}`;

      if (!apiKey) {
        console.log("Abandoned (Demo):", subject, "→", data.email);
        return NextResponse.json({ sent: false, demo: true, subject });
      }
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom(),
          to: data.email,
          subject,
          html,
        }),
      });
      return NextResponse.json({ sent: res.ok });
    }

    const statusSet =
      data.type && data.type !== "confirmation"
        ? STATUS_TEXTS[data.type]
        : null;
    const template = statusSet
      ? (() => {
          const t = statusSet[data.locale] || statusSet.de;
          return {
            subject: `ON ME HONEY B — ${t.subject} (${data.orderId})`,
            html: buildStatusHtml(
              t.title,
              t.body,
              data.orderId,
              data.type === "delivered",
            ),
          };
        })()
      : buildConfirmationEmail(
          data,
          designPreview,
          baueBestellbildMail(
            designs.map((d) => ({
              id: d.id,
              frontPreview: d.front_preview ?? null,
              backPreview: d.back_preview ?? null,
            })),
            data.locale,
          ),
        );
    const attachments: MailAnhang[] | undefined =
      "attachments" in template &&
      Array.isArray(template.attachments) &&
      template.attachments.length
        ? (template.attachments as MailAnhang[])
        : undefined;

    if (!apiKey) {
      console.log("E-Mail (Demo):", template.subject, "→", data.email);
      return NextResponse.json({
        sent: false,
        demo: true,
        subject: template.subject,
      });
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom(),
        to: data.email,
        subject: template.subject,
        html: template.html,
        ...(attachments ? { attachments } : {}),
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ sent: false, error: "Resend Fehler" });
    }

    return NextResponse.json({ sent: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Fehler";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
