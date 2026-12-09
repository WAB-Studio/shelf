import assert from "node:assert/strict";
import { test } from "node:test";

import { diffCounts, diffLines } from "./diff";

test("a changed line is its removal then its addition, and what did not change is left out", () => {
  const lines = diffLines("uno\ndos\ntres", "uno\nDOS\ntres\ncuatro");
  assert.deepEqual(lines, [
    { kind: "remove", text: "dos" },
    { kind: "add", text: "DOS" },
    { kind: "add", text: "cuatro" },
  ]);
  assert.deepEqual(diffCounts(lines), { added: 2, removed: 1 });
});

test("a first version adds every line it has and blank lines are never shown", () => {
  assert.deepEqual(diffLines("", "hola\n\nadiós"), [
    { kind: "add", text: "hola" },
    { kind: "add", text: "adiós" },
  ]);
});

test("a removal in the middle comes before the line after it", () => {
  assert.deepEqual(diffLines("a\nb\nc", "a\nc"), [{ kind: "remove", text: "b" }]);
});

test("the same text has no diff", () => {
  assert.deepEqual(diffLines("a\nb", "a\nb"), []);
});
