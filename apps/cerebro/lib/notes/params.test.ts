import assert from "node:assert/strict";
import { test } from "node:test";

import { parseNoteFilter } from "./params";

test("a filter is trimmed, and a tag loses its # and its case", () => {
  assert.deepEqual(parseNoteFilter({ q: "  cucuta ", folder: " Personal ", tag: "#Viaje" }), { q: "cucuta", folder: "Personal", tag: "viaje" });
});

test("a missing or repeated parameter is an empty filter or its first value", () => {
  assert.deepEqual(parseNoteFilter({}), { q: "", folder: "", tag: "" });
  assert.equal(parseNoteFilter({ q: ["uno", "dos"] }).q, "uno");
});

test("a bad field drops alone", () => {
  assert.deepEqual(parseNoteFilter({ q: "x".repeat(201), folder: "Personal", tag: "a b" }), { q: "", folder: "Personal", tag: "" });
});

test("the deepest folder a note can have still filters", () => {
  const folder = ["a".repeat(120), "b".repeat(120), "c".repeat(120)].join("/");
  assert.equal(parseNoteFilter({ folder }).folder, folder);
});

test("an accented tag, which tags_of collects, filters", () => {
  assert.equal(parseNoteFilter({ tag: "#Diseño/UX" }).tag, "diseño/ux");
});
