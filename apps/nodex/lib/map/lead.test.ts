import assert from "node:assert/strict";
import { test } from "node:test";

import { leadOf } from "./lead";

test("a heading that repeats the title is dropped and the Markdown goes", () => {
  assert.equal(leadOf("# Inicio\n\nHola **mundo**, mira [[Perfil|mi perfil]] y [la web](https://x.test) con `código`."), "Hola mundo, mira mi perfil y la web con código.");
});

test("an underscore inside an identifier or opening a name stays", () => {
  assert.equal(leadOf("Lee _CLAUDE y snake_case_name, pero _esto_ y __esto__ no."), "Lee _CLAUDE y snake_case_name, pero esto y esto no.");
});

test("a long lead is cut at a word with an ellipsis", () => {
  const lead = leadOf("palabra ".repeat(60), 50);
  assert.ok(lead.endsWith("palabra…"));
  assert.ok(lead.length <= 51);
});

test("code, tables and rules are left out, list marks go", () => {
  assert.equal(leadOf("```\nx = 1\n```\n| a | b |\n---\n- [ ] uno\n2. dos"), "uno dos");
});
