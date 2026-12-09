import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { loadKey, open, seal, SecretsKeyError } from "./crypto";

const key = randomBytes(32);
const context = "note-1:Wi-Fi";

test("a value sealed opens to itself, and each write has its own iv", () => {
  const first = seal("clave ñandú ✓", key, context);
  const second = seal("clave ñandú ✓", key, context);
  assert.equal(open(first, key, context), "clave ñandú ✓");
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
  assert.equal(first.keyVersion, 1);
  assert.equal(Buffer.from(first.iv, "base64").length, 12);
});

test("a changed ciphertext, tag or context fails to open", () => {
  const sealed = seal("1234", key, context);
  const flipped = Buffer.from(sealed.ciphertext, "base64");
  flipped[0] ^= 1;
  assert.throws(() => open({ ...sealed, ciphertext: flipped.toString("base64") }, key, context));
  assert.throws(() => open({ ...sealed, authTag: randomBytes(16).toString("base64") }, key, context));
  assert.throws(() => open(sealed, key, "note-2:Wi-Fi"));
});

test("another key fails to open", () => {
  assert.throws(() => open(seal("1234", key, context), randomBytes(32), context));
});

test("a missing or misshapen key fails closed", () => {
  assert.throws(() => loadKey(undefined), SecretsKeyError);
  assert.throws(() => loadKey(""), SecretsKeyError);
  assert.throws(() => loadKey(randomBytes(16).toString("base64")), SecretsKeyError);
  assert.equal(loadKey(key.toString("base64")).length, 32);
});
