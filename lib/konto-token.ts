import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const sessionSeconds = 30 * 86400;
export const cookieName = "__Host-konto";
export const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenValid(expires: number, used: Date | null, now: number) {
  return used === null && expires > now;
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function session(id: string, secret: string, now = Date.now()) {
  const payload = id + "." + (now + sessionSeconds * 1000);
  return payload + "." + sign(payload, secret);
}

export function sessionId(
  value?: string,
  secret = process.env.KONTO_SECRET,
  now = Date.now(),
) {
  if (!secret || !value) return null;
  const [id, expires, mac, extra] = value.split(".");
  if (!id || !mac || extra !== undefined || !(Number(expires) > now))
    return null;
  const expected = Buffer.from(sign(id + "." + expires, secret));
  const actual = Buffer.from(mac);
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? id
    : null;
}
