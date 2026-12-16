import { randomBytes } from "node:crypto";
import { saveToken } from "@/lib/konto-db";
import { hashToken } from "@/lib/konto-token";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { emailFrom } from "@/lib/email-from";
import { siteUrl } from "@/lib/site-url";

const mail = {
  de: [
    "Dein Anmeldelink",
    "Mein Konto öffnen",
    "Dieser Link gilt einmalig für 15 Minuten. Du hast ihn nicht angefordert? Ignoriere diese Nachricht.",
  ],
  en: [
    "Your sign-in link",
    "Open my account",
    "Use this link once within 15 minutes. If you didn’t request it, ignore this email.",
  ],
  ro: [
    "Linkul tău de autentificare",
    "Deschide contul meu",
    "Linkul poate fi folosit o singură dată în 15 minute. Dacă nu l-ai solicitat, ignoră acest mesaj.",
  ],
};

export async function POST(request: Request) {
  const reply = Response.json({ ok: true });
  const key = process.env.RESEND_API_KEY;
  if (
    !process.env.KONTO_SECRET ||
    !key ||
    process.env.NODE_ENV === "test" ||
    process.env.KONTO_TEST === "1" ||
    !checkRateLimit("konto:" + clientIp(request), 10, 900000).ok
  )
    return reply;

  try {
    const { email: input, locale } = await request.json();
    const email = typeof input === "string" ? input.trim().toLowerCase() : "";
    if (
      email.length > 254 ||
      !/^[a-z0-9_+.'%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) ||
      !checkRateLimit("konto-mail:" + hashToken(email), 3, 900000).ok
    )
      return reply;

    const token = randomBytes(32).toString("hex");
    await saveToken(email, token);
    const url = siteUrl + "/konto?token=" + token;
    const [subject, button, note] =
      mail[locale === "en" || locale === "ro" ? (locale as "en" | "ro") : "de"];
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom(),
        to: email,
        subject: subject + " · ON ME HONEY B",
        text: button + ": " + url + "\n\n" + note,
        html: `<div style="background:#101010;color:#fff;padding:36px;font:16px/1.6 Arial,sans-serif">
          <strong style="letter-spacing:3px;color:#dfbf62">ON ME HONEY B</strong>
          <h1 style="font-size:24px">${subject}</h1>
          <a style="display:inline-block;background:#dfbf62;color:#111;padding:12px 22px;border-radius:8px;font-weight:bold" href="${url}">${button}</a>
          <p style="color:#ccc">${note}</p></div>`,
      }),
    });
    if (!result.ok) console.error("Kontomail abgelehnt", result.status);
  } catch {
    console.error("Anmeldelink konnte nicht versendet werden");
  }
  return reply;
}
