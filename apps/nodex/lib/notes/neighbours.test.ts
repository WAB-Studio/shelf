import assert from "node:assert/strict";
import { test } from "node:test";

import { neighbourLine, neighboursOf } from "./neighbours";

const notes = [
  { id: "a", title: "Alfa" },
  { id: "b", title: "Beta" },
  { id: "c", title: "Gamma" },
  { id: "d", title: "Delta" },
];

test("each neighbour is marked by the way its link goes", () => {
  const found = neighboursOf(
    { id: "a", title: "Alfa", linkTargets: ["beta", "Gamma", "Nada", "Alfa"], backlinks: [{ id: "b", title: "Beta", line: "ver [[Alfa]]" }, { id: "d", title: "Delta", line: "otra" }] },
    notes,
  );
  assert.deepEqual(found, [
    { id: "b", title: "Beta", direction: "both", line: "ver Alfa" },
    { id: "d", title: "Delta", direction: "in", line: "otra" },
    { id: "c", title: "Gamma", direction: "out", line: "" },
  ]);
});

test("a note nothing joins has no neighbours", () => {
  assert.deepEqual(neighboursOf({ id: "a", title: "Alfa", linkTargets: [], backlinks: [] }, notes), []);
});

test("a neighbour's line is words, its code kept, and empty when it only names the open note or declares the replacement", () => {
  assert.equal(neighbourLine("- **CRM**: el `CRM` lee por caja, ver [[Alfa|la alfa]] y [sitio](https://x.co)", "Alfa"), "CRM: el CRM lee por caja, ver la alfa y sitio");
  assert.equal(neighbourLine("- [[Alfa]]", "Alfa"), "");
  assert.equal(neighbourLine("Reemplaza a: [[Alfa]]", "Alfa"), "");
  assert.equal(neighbourLine("## Ver también [[Alfa]]", "Alfa"), "Ver también Alfa");
});
