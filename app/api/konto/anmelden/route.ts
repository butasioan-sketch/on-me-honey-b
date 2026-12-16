import { NextResponse } from "next/server";
import { redeem } from "@/lib/konto-db";
import {
  cookieName,
  cookieOptions,
  session,
  sessionSeconds,
} from "@/lib/konto-token";

const gueltig = (t: string) => /^[a-f0-9]{64}$/.test(t);

/** GET löst NICHT ein: Mail-Scanner öffnen Links automatisch und würden ihn verbrauchen.
 *  Der Link führt zur Kontoseite, dort bestätigt der Kunde mit „Jetzt anmelden“ (POST). */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const ziel = new URL(
    gueltig(token) ? `/konto?token=${token}` : "/konto?invalid=1",
    request.url,
  );
  const response = NextResponse.redirect(ziel);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function POST(request: Request) {
  const secret = process.env.KONTO_SECRET;
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token") ?? "");
  const id = secret && gueltig(token) ? await redeem(token) : null;
  const response = NextResponse.redirect(
    new URL(id ? "/konto" : "/konto?invalid=1", request.url),
    303,
  );
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (id && secret) {
    response.cookies.set(cookieName, session(id, secret), {
      ...cookieOptions,
      maxAge: sessionSeconds,
    });
  }
  return response;
}
