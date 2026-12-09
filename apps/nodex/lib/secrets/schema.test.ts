import assert from "node:assert/strict";
import { test } from "node:test";

import { saveSecretSchema, secretProblem } from "./schema";

const noteId = "6f0c9a4e-0b52-4d7a-9a52-1c6a2f7d0e11";

test("a label is trimmed and a value up to 2000 characters passes", () => {
  const parsed = saveSecretSchema.parse({ noteId, label: "  Wi-Fi de la casa ", value: "x".repeat(2000) });
  assert.equal(parsed.label, "Wi-Fi de la casa");
});

test("an empty or long label or value is refused by key", () => {
  const problem = (input: object) => {
    const result = saveSecretSchema.safeParse({ noteId, label: "Wi-Fi", value: "x", ...input });
    return result.success ? null : secretProblem(result.error);
  };
  assert.equal(problem({ label: " " }), "labelEmpty");
  assert.equal(problem({ label: "a".repeat(81) }), "labelLong");
  assert.equal(problem({ label: "a\nb" }), "labelLines");
  assert.equal(problem({ value: "" }), "valueEmpty");
  assert.equal(problem({ value: "x".repeat(2001) }), "valueLong");
});

test("a label that pairs a secret with its value is refused", () => {
  const result = saveSecretSchema.safeParse({ noteId, label: "PIN: 1234", value: "x" });
  assert.equal(result.success ? null : secretProblem(result.error), "labelSecret");
});
