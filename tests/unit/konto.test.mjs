import { test } from "node:test";
import assert from "node:assert/strict";
import { lader } from "./laden.mjs";

const { hashToken, tokenValid, session, sessionId } = await lader()("lib/konto-token.ts");

test("SHA-256 und Einmaligkeit bis zur Ablaufgrenze", () => {
  assert.equal(hashToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(tokenValid(100, null, 99), true);
  assert.equal(tokenValid(100, null, 100), false);
  assert.equal(tokenValid(100, new Date(98), 99), false);
});

test("Sitzung ist signiert und endet nach 30 Tagen", () => {
  const value = session("id", "test", 0);
  assert.equal(sessionId(value, "test", 1), "id");
  assert.equal(sessionId(value.replace("id", "abc"), "test", 1), null);
  assert.equal(sessionId(value, "test", 30 * 86400000), null);
  assert.equal(sessionId(value, "", 1), null);
});
