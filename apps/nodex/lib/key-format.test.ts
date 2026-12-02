import assert from "node:assert/strict";
import { test } from "node:test";

import { bearerOf, claudeCodeCommand, CODE_PREFIX, isKey, KEY_PREFIX, keyNameSchema, newSecret } from "./key-format";

test("a minted key has its prefix, is a key and differs each time", () => {
  const key = newSecret(KEY_PREFIX);
  assert.ok(key.startsWith("ndk_") && isKey(key));
  assert.notEqual(key, newSecret(KEY_PREFIX));
  assert.ok(newSecret(CODE_PREFIX).startsWith("ndc_") && !isKey(newSecret(CODE_PREFIX)));
});

test("only a Bearer header with a Nodex key yields a bearer", () => {
  const key = newSecret(KEY_PREFIX);
  assert.equal(bearerOf(`Bearer ${key}`), key);
  assert.equal(bearerOf(key), null);
  assert.equal(bearerOf("Bearer whk_abc"), null);
  assert.equal(bearerOf(null), null);
});

test("a key minted before the rename still yields a bearer", () => {
  const key = `cbk_${"a".repeat(43)}`;
  assert.equal(bearerOf(`Bearer ${key}`), key);
});

test("a key name is trimmed and holds 1 to 80 characters", () => {
  assert.equal(keyNameSchema.parse("  Claude Code "), "Claude Code");
  assert.equal(keyNameSchema.safeParse("   ").success, false);
  assert.equal(keyNameSchema.safeParse("x".repeat(81)).success, false);
});

test("the Claude Code command names the connector and the bearer", () => {
  assert.equal(
    claudeCodeCommand("https://nodex.example", "ndk_k"),
    'claude mcp add --transport http nodex https://nodex.example/mcp --header "Authorization: Bearer ndk_k"',
  );
});
