import { createHash, timingSafeEqual } from "node:crypto";

/** Zeitkonstanter String-Vergleich. Beide Seiten werden vorher gehasht,
 *  damit auch unterschiedliche Längen nichts über das Geheimnis verraten. */
export function safeEqual(a: string, b: string): boolean {
  const h = (s: string) => createHash("sha256").update(s, "utf8").digest();
  return timingSafeEqual(h(a), h(b));
}

/** Passwort aus einem Basic-Auth-Header. Getrennt wird nur am ERSTEN ':',
 *  damit Passwörter mit ':' funktionieren. null bei fehlendem/kaputtem Header. */
export function parseBasicAuthPassword(
  header: string | null | undefined,
): string | null {
  if (!header?.startsWith("Basic ")) return null;
  const decoded = Buffer.from(header.slice(6).trim(), "base64").toString(
    "utf-8",
  );
  const i = decoded.indexOf(":");
  if (i < 0) return null;
  return decoded.slice(i + 1);
}

/** Admin-Basic-Auth für Route-Handler und proxy.ts: fail-closed (ohne ADMIN_PASSWORD immer false),
 *  zeitkonstanter Vergleich, Passwort darf ':' enthalten. */
export function isAdminRequest(request: Request): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return false;
  const password = parseBasicAuthPassword(request.headers.get("authorization"));
  if (password === null) return false;
  return safeEqual(password, adminPassword);
}

/** x-internal-key zeitkonstant prüfen; ohne INTERNAL_API_KEY immer false. */
export function hasValidInternalKey(request: Request): boolean {
  const internalKey = process.env.INTERNAL_API_KEY;
  if (!internalKey) return false;
  const given = request.headers.get("x-internal-key");
  if (given === null) return false;
  return safeEqual(given, internalKey);
}
