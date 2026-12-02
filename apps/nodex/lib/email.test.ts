import assert from "node:assert/strict";
import { test } from "node:test";

import { signInCodeSchema, signInEmailSchema } from "./email";

test("an address is trimmed and lowered before it meets the allow-list", () => {
  assert.equal(signInEmailSchema.parse("  Ana@Example.COM "), "ana@example.com");
});

test("a string that is not an address is refused", () => {
  assert.equal(signInEmailSchema.safeParse("ana").success, false);
  assert.equal(signInEmailSchema.safeParse("").success, false);
});

test("a sign-in code is exactly six digits", () => {
  assert.equal(signInCodeSchema.parse(" 123456 "), "123456");
  for (const bad of ["12345", "1234567", "12345a", ""]) assert.equal(signInCodeSchema.safeParse(bad).success, false, bad);
});
