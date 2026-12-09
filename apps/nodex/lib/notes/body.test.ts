import assert from "node:assert/strict";
import { test } from "node:test";

import { setTask, withoutTitle } from "./body";

test("an opening title line goes, and the lines below keep their numbers", () => {
  assert.equal(withoutTitle("# Avícola\n\nTexto\n- [ ] a"), "\n\nTexto\n- [ ] a");
  assert.equal(withoutTitle("\n# Avícola\nTexto"), "\n\nTexto");
});

test("a body that does not open with a title, or opens with a deeper heading, is whole", () => {
  assert.equal(withoutTitle("Texto\n# Otro"), "Texto\n# Otro");
  assert.equal(withoutTitle("## Sección\nTexto"), "## Sección\nTexto");
  assert.equal(withoutTitle("#etiqueta y más"), "#etiqueta y más");
});

test("a task box is set on its line alone", () => {
  const body = "- [ ] uno\n  * [x] dos\ntexto [ ] no";
  assert.equal(setTask(body, 1, true), "- [x] uno\n  * [x] dos\ntexto [ ] no");
  assert.equal(setTask(body, 2, false), "- [ ] uno\n  * [ ] dos\ntexto [ ] no");
  assert.equal(setTask(body, 3, true), null);
  assert.equal(setTask(body, 9, true), null);
});
