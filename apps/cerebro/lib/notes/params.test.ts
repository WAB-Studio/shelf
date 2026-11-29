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

test("a value over its length is no filter at all", () => {
  assert.deepEqual(parseNoteFilter({ q: "x".repeat(201), folder: "Personal" }), { q: "", folder: "", tag: "" });
});
