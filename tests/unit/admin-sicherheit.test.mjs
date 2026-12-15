// Unit-Tests Admin-Sicherheit (ohne DB/Build/Browser):
//   - Admin-Alert meldet nur Erfolg, wenn der Mail-Dienst bestätigt
//   - Basic-Auth mit ':' im Passwort, zeitkonstanter Vergleich, Internal-Key
//   - Fehlversuch-Zähler (peekRateLimit zählt nicht hoch)
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { lader } from "./laden.mjs";

const laden = lader();
const basic = (user, pw) =>
  "Basic " + Buffer.from(`${user}:${pw}`, "utf-8").toString("base64");

function stille() {
  const orig = { error: console.error, warn: console.warn };
  const log = [];
  console.error = (...a) => log.push(a.join(" "));
  console.warn = (...a) => log.push(a.join(" "));
  return { log, zurueck: () => Object.assign(console, orig) };
}

describe("admin-alert", () => {
  const env = { ...process.env };
  const fetchOrig = globalThis.fetch;
  let s;
  beforeEach(() => {
    s = stille();
    process.env.ADMIN_ALERT_EMAIL = "admin@example.invalid";
    process.env.RESEND_API_KEY = "test-key";
    process.env.INTERNAL_API_KEY = "intern";
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:1";
  });
  afterEach(() => {
    s.zurueck();
    globalThis.fetch = fetchOrig;
    process.env = { ...env };
  });

  const order = { id: "ORD-T1", amountTotal: 4499, items: [] };

  test("HTTP 200 mit sent:false ist KEIN Erfolg", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ sent: false }), { status: 200 });
    const { notifyAdminOrderIssue } = await laden("lib/admin-alert.ts");
    assert.equal(await notifyAdminOrderIssue(order, "on_hold"), false);
    assert.ok(s.log.some((m) => m.includes("NICHT bestätigt")));
  });

  test("HTTP 200 mit sent:true ist Erfolg", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ sent: true }), { status: 200 });
    const { notifyAdminOrderIssue } = await laden("lib/admin-alert.ts");
    assert.equal(await notifyAdminOrderIssue(order, "missing_design"), true);
  });

  test("Netzwerkfehler ist KEIN Erfolg", async () => {
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    const { notifyAdminOrderIssue } = await laden("lib/admin-alert.ts");
    assert.equal(await notifyAdminOrderIssue(order, "on_hold"), false);
  });

  test("Webhook-Alert: Resend-Ablehnung wird geloggt und ist KEIN Erfolg", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "invalid" }), { status: 422 });
    const { notifyAdminWebhookError } = await laden("lib/admin-alert.ts");
    assert.equal(await notifyAdminWebhookError("cs_test", new Error("x")), false);
    assert.ok(s.log.some((m) => m.includes("abgelehnt") && m.includes("422")));
  });

  test("Webhook-Alert: Resend 200 ist Erfolg", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ id: "e1" }), { status: 200 });
    const { notifyAdminWebhookError } = await laden("lib/admin-alert.ts");
    assert.equal(await notifyAdminWebhookError("cs_test", new Error("x")), true);
  });
});

describe("admin-auth", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  test("parseBasicAuthPassword trennt nur am ersten ':'", async () => {
    const { parseBasicAuthPassword } = await laden("lib/admin-auth.ts");
    assert.equal(parseBasicAuthPassword(basic("admin", "a:b:c")), "a:b:c");
    assert.equal(parseBasicAuthPassword(basic("", "geheim")), "geheim");
    assert.equal(parseBasicAuthPassword("Bearer xyz"), null);
    assert.equal(parseBasicAuthPassword(null), null);
    assert.equal(
      parseBasicAuthPassword("Basic " + Buffer.from("ohneDoppelpunkt").toString("base64")),
      null,
    );
  });

  test("isAdminRequest akzeptiert Passwort mit ':'", async () => {
    process.env.ADMIN_PASSWORD = "pa:ss:wort";
    const { isAdminRequest } = await laden("lib/admin-auth.ts");
    const req = (h) => new Request("http://x/admin", { headers: h ? { authorization: h } : {} });
    assert.equal(isAdminRequest(req(basic("admin", "pa:ss:wort"))), true);
    assert.equal(isAdminRequest(req(basic("admin", "pa"))), false);
    assert.equal(isAdminRequest(req(null)), false);
  });

  test("fail-closed ohne ADMIN_PASSWORD", async () => {
    delete process.env.ADMIN_PASSWORD;
    const { isAdminRequest } = await laden("lib/admin-auth.ts");
    const r = new Request("http://x/admin", { headers: { authorization: basic("a", "") } });
    assert.equal(isAdminRequest(r), false);
  });

  test("safeEqual: zeitkonstanter Vergleich, auch bei ungleicher Länge", async () => {
    const { safeEqual } = await laden("lib/admin-auth.ts");
    assert.equal(safeEqual("geheim", "geheim"), true);
    assert.equal(safeEqual("geheim", "geheiM"), false);
    assert.equal(safeEqual("kurz", "deutlich-laenger"), false);
    assert.equal(safeEqual("", ""), true);
  });

  test("hasValidInternalKey: zeitkonstant, fail-closed ohne Env", async () => {
    const { hasValidInternalKey } = await laden("lib/admin-auth.ts");
    const req = (k) =>
      new Request("http://x/api/email", { headers: k === null ? {} : { "x-internal-key": k } });
    delete process.env.INTERNAL_API_KEY;
    assert.equal(hasValidInternalKey(req("")), false);
    assert.equal(hasValidInternalKey(req(null)), false);
    process.env.INTERNAL_API_KEY = "intern-123";
    assert.equal(hasValidInternalKey(req("intern-123")), true);
    assert.equal(hasValidInternalKey(req("intern-12")), false);
    assert.equal(hasValidInternalKey(req(null)), false);
  });
});

describe("rate-limit für Fehlversuche", () => {
  test("peekRateLimit zählt nicht, sperrt nach Limit", async () => {
    const { peekRateLimit, checkRateLimit } = await laden("lib/rate-limit.ts");
    const key = `test-login-${Date.now()}`;
    for (let i = 0; i < 5; i++) assert.equal(peekRateLimit(key, 3).ok, true);
    for (let i = 0; i < 3; i++) checkRateLimit(key, 3, 60_000);
    const r = peekRateLimit(key, 3);
    assert.equal(r.ok, false);
    assert.ok(r.retryAfter >= 1);
  });
});
