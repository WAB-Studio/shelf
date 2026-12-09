import assert from "node:assert/strict";
import { test } from "node:test";

import { isNewFolder, splitTags } from "./facets";

const many = Array.from({ length: 12 }, (_, index) => ({ tag: `t${String(index).padStart(2, "0")}`, count: 20 - index }));

test("only tags of two notes or more are offered, ten shown and the rest behind «Más…»", () => {
  const { shown, more } = splitTags([...many, { tag: "sola", count: 1 }], "");
  assert.equal(shown.length, 10);
  assert.equal(shown[0].tag, "t00");
  assert.deepEqual(more.map((entry) => entry.tag), ["t10", "t11"]);
});

test("a tie keeps the alphabet and a single-use tag is never offered", () => {
  const { shown, more } = splitTags([{ tag: "b", count: 2 }, { tag: "a", count: 2 }, { tag: "c", count: 1 }], "");
  assert.deepEqual(shown.map((entry) => entry.tag), ["a", "b"]);
  assert.deepEqual(more, []);
});

test("the tag being filtered by shows even when it is used once", () => {
  assert.deepEqual(splitTags([{ tag: "sola", count: 1 }], "sola").shown, [{ tag: "sola", count: 1 }]);
});

test("a typed folder is new when no note's folder is that, and the root is never new", () => {
  const folders = ["Equipos", "Equipos/Sub"];
  assert.equal(isNewFolder("Equipos", folders), false);
  assert.equal(isNewFolder(" Equipos/Sub ", folders), false);
  assert.equal(isNewFolder("Viajes", folders), true);
  assert.equal(isNewFolder("", folders), false);
});
