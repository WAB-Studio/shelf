import assert from "node:assert/strict";
import { test } from "node:test";

import { snippetParts } from "./snippet";

test("the hit is marked, the Markdown comes off and «…» shows where the note was cut", () => {
  const body = "## Plan: usa [[Gateron Yellow]] con `hot-swap` ya";
  const marked = "## Plan: usa <<~[[Gateron Yellow]]~>> con `hot-swap` ya";
  assert.deepEqual(snippetParts(body, marked, 10, 500), [
    { text: "…Plan: usa " },
    { text: "Gateron Yellow", match: true },
    { text: " con hot-swap ya…" },
  ]);
});

test("a fragment from the start and to the end has no ellipsis, and without marks nothing is marked", () => {
  assert.deepEqual(snippetParts("Hola mundo", null, 0, 10), [{ text: "Hola mundo" }]);
});
