import assert from "node:assert/strict";
import { test } from "node:test";

import { neighboursOf } from "./neighbours";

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
    { id: "b", title: "Beta", direction: "both", line: "ver [[Alfa]]" },
    { id: "d", title: "Delta", direction: "in", line: "otra" },
    { id: "c", title: "Gamma", direction: "out", line: "" },
  ]);
});

test("a note nothing joins has no neighbours", () => {
  assert.deepEqual(neighboursOf({ id: "a", title: "Alfa", linkTargets: [], backlinks: [] }, notes), []);
});
