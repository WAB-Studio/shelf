import assert from "node:assert/strict";
import { test } from "node:test";

import { say } from "@/lib/mcp/shape";
import { saveBrowserSecretSchema } from "@/lib/secrets/schema";

import { createVault, sealValue } from "./crypto";
import { newPassphraseSchema, vaultProblem, vaultRecordSchema } from "./schema";

const noteId = "6f0c9a4e-0b52-4d7a-9a52-1c6a2f7d0e11";

test("a passphrase needs 12 characters and the same twice", () => {
  const problem = (input: object) => {
    const result = newPassphraseSchema.safeParse({ passphrase: "una frase larga", again: "una frase larga", ...input });
    return result.success ? null : vaultProblem(result.error);
  };
  assert.equal(problem({}), null);
  assert.equal(problem({ passphrase: "corta", again: "corta" }), "passphraseShort");
  assert.equal(problem({ again: "otra frase larga" }), "passphraseMismatch");
});

test("the record a browser makes passes the server's schema, and a weakened one does not", async () => {
  const { record } = await createVault("una frase larga y secreta");
  assert.equal(vaultRecordSchema.safeParse(record).success, true);
  assert.equal(vaultRecordSchema.safeParse({ ...record, iterations: 1000 }).success, false);
  assert.equal(vaultRecordSchema.safeParse({ ...record, kdf: "md5" }).success, false);
  assert.equal(vaultRecordSchema.safeParse({ ...record, salt: "AAAA" }).success, false);
});

test("what the browser seals passes the server's schema as it is, and a ciphertext without a tag does not", async () => {
  const { key } = await createVault("una frase larga y secreta");
  const sealed = await sealValue(key, "x".repeat(2000), `${noteId}:Wi-Fi`);
  assert.equal(saveBrowserSecretSchema.safeParse({ noteId, label: "Wi-Fi", ...sealed }).success, true);
  assert.equal(saveBrowserSecretSchema.safeParse({ noteId, label: "Wi-Fi", ...sealed, authTag: "" }).success, false);
  assert.equal(saveBrowserSecretSchema.safeParse({ noteId, label: "PIN: 1234", ...sealed }).success, false);
});

test("Claude is told a «solo yo» secret is the person's to open on the web, and cannot replace it", () => {
  assert.match(say("mcp.errors.onlyMe"), /solo yo/);
  assert.match(say("mcp.errors.onlyMe"), /web/);
  assert.match(say("mcp.errors.onlyMeKept"), /No se cambió nada/);
});
