import assert from "node:assert/strict";
import { test } from "node:test";

import { createVault, fromBase64, ITERATIONS, openValue, sealValue, unlockVault } from "./crypto";

const passphrase = "una frase larga y secreta";
const context = "note-1:Wi-Fi";

test("a vault is made with 600 000 iterations and a 16-byte salt, and its passphrase opens it", async () => {
  const { key, record } = await createVault(passphrase);
  assert.equal(record.iterations, ITERATIONS);
  assert.equal(ITERATIONS, 600_000);
  assert.equal(fromBase64(record.salt).length, 16);
  assert.equal(fromBase64(record.verifierIv).length, 12);
  assert.equal(key.extractable, false);
  const again = await unlockVault(passphrase, record);
  assert.ok(again);
  const sealed = await sealValue(key, "clave ñandú ✓", context);
  assert.equal(await openValue(again, sealed, context), "clave ñandú ✓");
});

test("a wrong passphrase does not unlock", async () => {
  const { record } = await createVault(passphrase);
  assert.equal(await unlockVault("otra frase distinta", record), null);
});

test("each write has its own iv and a value opens only under its own note and label", async () => {
  const { key } = await createVault(passphrase);
  const first = await sealValue(key, "1234", context);
  const second = await sealValue(key, "1234", context);
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
  assert.equal(fromBase64(first.iv).length, 12);
  assert.equal(fromBase64(first.authTag).length, 16);
  await assert.rejects(openValue(key, first, "note-2:Wi-Fi"));
  await assert.rejects(openValue(key, { ...first, authTag: second.authTag }, context));
});

test("another vault's key does not open the value", async () => {
  const mine = await createVault(passphrase);
  const theirs = await createVault(passphrase);
  const sealed = await sealValue(mine.key, "1234", context);
  await assert.rejects(openValue(theirs.key, sealed, context));
});
