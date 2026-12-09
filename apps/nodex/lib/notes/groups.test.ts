import assert from "node:assert/strict";
import { test } from "node:test";

import { childrenOf, groupOf, isUnder, relativeTo } from "./groups";

test("with no folder chosen every note falls in its top-level folder", () => {
  assert.equal(groupOf("Proyectos/Turno", ""), "Proyectos");
  assert.equal(groupOf("Trabajo/Iridian/EdNet", ""), "Trabajo");
  assert.equal(groupOf("", ""), "");
});

test("inside a folder, its own notes stay with it and the rest fall in its child folders", () => {
  assert.equal(groupOf("Trabajo", "Trabajo"), "Trabajo");
  assert.equal(groupOf("Trabajo/Iridian/EdNet", "Trabajo"), "Trabajo/Iridian");
  assert.equal(groupOf("Trabajo/Iridian/EdNet", "Trabajo/Iridian"), "Trabajo/Iridian/EdNet");
});

test("a folder that only shares a prefix is not under another", () => {
  assert.equal(isUnder("Proyectos2/x", "Proyectos"), false);
  assert.equal(isUnder("Proyectos/x", "Proyectos"), true);
});

test("a group's children are the next level down, each once", () => {
  assert.deepEqual(childrenOf("Proyectos", ["Proyectos", "Proyectos/Turno", "Proyectos/Shelf/a", "Proyectos/Shelf", "Compras"]), ["Proyectos/Shelf", "Proyectos/Turno"]);
  assert.equal(relativeTo("Proyectos/Turno", "Proyectos"), "Turno");
});
