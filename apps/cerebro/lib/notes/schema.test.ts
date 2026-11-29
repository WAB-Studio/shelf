import assert from "node:assert/strict";
import { test } from "node:test";
import type { ZodType } from "zod";

import { failureOf, folderSchema, newNoteSchema, renameSchema, saveSchema, titleSchema } from "./schema";

const id = "6f1f6c1e-0c35-4d6f-9d3a-2f7d5b1d0a11";
const failure = (input: unknown, schema: ZodType = newNoteSchema) => {
  const parsed = schema.safeParse(input);
  return parsed.success ? null : failureOf(parsed.error);
};

test("a title is NFC, trimmed, and 1 to 120 characters", () => {
  assert.equal(titleSchema.parse("  Café "), "Café");
  assert.equal(titleSchema.safeParse("   ").success, false);
  assert.equal(titleSchema.safeParse("x".repeat(121)).success, false);
});

test("a title with a forbidden character, a leading dot or a Windows name is refused", () => {
  for (const [title, code] of [["a/b", "titleChars"], ["a#b", "titleChars"], [".oculta", "titleDot"], ["CON", "titleReserved"], ["nul.txt", "titleReserved"]] as const) {
    assert.deepEqual(failure({ title, folder: "", body: "" }), { field: "title", code });
  }
  assert.equal(titleSchema.safeParse("Consola").success, true);
});

test("a folder is up to three names, none reserved or ending in a dot", () => {
  assert.equal(folderSchema.parse(""), "");
  assert.equal(folderSchema.parse("Compras / Teclado"), "Compras/Teclado");
  assert.equal(folderSchema.safeParse("a/b/c/d").success, false);
  assert.equal(folderSchema.safeParse("a:b").success, false);
  assert.equal(folderSchema.safeParse("Equipos/aux").success, false);
  assert.equal(folderSchema.safeParse("Equipos.").success, false);
});

test("a body over 100 000 characters is refused", () => {
  assert.deepEqual(failure({ title: "T", folder: "", body: "x".repeat(100_001) }), { field: "body", code: "bodyLong" });
});

test("a secret is refused with its line, on the form's schema and the save's alike", () => {
  const body = "uno\nPIN: 4821";
  assert.deepEqual(failure({ title: "T", folder: "", body }), { field: "body", code: "secret", line: 2, kind: "label" });
  assert.deepEqual(failure({ id, baseVersion: 1, title: "T", folder: "", body }, saveSchema), { field: "body", code: "secret", line: 2, kind: "label" });
  assert.deepEqual(failure({ id, baseVersion: 1, title: "4111111111111111" }, renameSchema), { field: "title", code: "secret", line: 1, kind: "card" });
});

test("a save names its base version", () => {
  assert.equal(saveSchema.safeParse({ id, baseVersion: 0, title: "T", folder: "", body: "" }).success, false);
  assert.equal(saveSchema.safeParse({ id: "x", baseVersion: 1, title: "T", folder: "", body: "" }).success, false);
  assert.equal(saveSchema.safeParse({ id, baseVersion: 3, title: "T", folder: "", body: "" }).success, true);
});

test("the words alone pass", () => {
  assert.equal(newNoteSchema.safeParse({ title: "T", folder: "", body: "nunca guardes contraseñas" }).success, true);
});

test("a folder that is a card number is refused as a secret on the folder", () => {
  assert.deepEqual(failure({ title: "T", folder: "4111111111111111", body: "" }), { field: "folder", code: "secret", line: 1, kind: "card" });
});
