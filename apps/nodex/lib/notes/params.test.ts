import assert from "node:assert/strict";
import { test } from "node:test";

import { parseNoteFilter, parseNoteFilterStrict } from "./params";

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

test("the page drops a folder no note can have and the tools refuse it, both from one parse", () => {
  assert.equal(parseNoteFilter({ folder: "a:b" }).folder, "");
  assert.deepEqual(parseNoteFilterStrict({ folder: "a:b" }), { invalid: "folder" });
  assert.deepEqual(parseNoteFilterStrict({ q: "x".repeat(201) }), { invalid: "q" });
  assert.deepEqual(parseNoteFilterStrict({ folder: "Compras / Teclado" }), { q: "", folder: "Compras/Teclado", tag: "" });
});

test("a tag that does not start with a letter is no tag (RC-52)", () => {
  assert.deepEqual(parseNoteFilter({ tag: "#1044" }), { q: "", folder: "", tag: "" });
});
