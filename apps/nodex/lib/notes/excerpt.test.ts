import assert from "node:assert/strict";
import { test } from "node:test";

import { excerpt } from "./excerpt";

test("headings, code and rules are left out; the words keep their order", () => {
  assert.equal(excerpt("# Teclado\n\nDistribución **75 %**, aluminio.\n```\nnpm i\n```\n---\n- Switches [[Gateron Yellow]]"), "Distribución 75 %, aluminio. Switches Gateron Yellow");
});

test("a link keeps its text and an aliased wiki link its alias", () => {
  assert.equal(excerpt("Ver [la guía](https://x.y) y [[Plan|el plan]]."), "Ver la guía y el plan.");
});

test("a long opening is cut at a word with an ellipsis", () => {
  const cut = excerpt("palabra ".repeat(40), 30);
  assert.ok(cut.endsWith("…"));
  assert.ok(cut.length <= 31);
  assert.ok(!cut.includes("palab…"));
});

test("a note with only a heading has no excerpt", () => {
  assert.equal(excerpt("# Solo título\n"), "");
});
