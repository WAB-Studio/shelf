import assert from "node:assert/strict";
import { test } from "node:test";

import { replacesLine, replacesOf } from "./replaces";

test("the links on a «Reemplaza a:» line are what the note replaces, once each, in order", () => {
  assert.deepEqual(replacesOf("Texto\nReemplaza a: [[Arquitectura A]] y [[Plan viejo|el plan]]\nfin"), ["Arquitectura A", "Plan viejo"]);
  assert.deepEqual(replacesOf("Reemplaza a: [[Uno]]\nReemplaza a: [[uno]] [[Dos]]"), ["Uno", "Dos"]);
});

test("the label ignores case, accents, a list dash, a quote mark and bold", () => {
  for (const line of ["REEMPLAZA A: [[X]]", "- reemplaza a : [[X]]", "> Reemplaza a: [[X]]", "**Reemplaza a:** [[X]]", "Reemplaza a:[[X]]"]) {
    assert.deepEqual(replacesOf(line), ["X"], line);
  }
});

test("a link elsewhere, in code or after other words is not a replacement", () => {
  assert.deepEqual(replacesOf("Ver [[X]] que reemplaza a: [[Y]]"), []);
  assert.deepEqual(replacesOf("```\nReemplaza a: [[X]]\n```"), []);
  assert.deepEqual(replacesOf("`Reemplaza a: [[X]]`"), []);
  assert.deepEqual(replacesOf("Reemplaza a: nada"), []);
});

test("the appended line is read back as the title it names", () => {
  assert.deepEqual(replacesOf(replacesLine("Arquitectura A")), ["Arquitectura A"]);
});
