import assert from "node:assert/strict";
import { test } from "node:test";

import { folderColour, ROOT_COLOUR } from "./theme";

test("the named folders and the root keep their colours", () => {
  assert.equal(folderColour(""), ROOT_COLOUR);
  assert.equal(folderColour("Equipos"), "#8FBFA9");
  assert.equal(folderColour("Personal"), "#9DB4D6");
  assert.equal(folderColour("Compras"), "#D9B98A");
  assert.equal(folderColour("Diario"), "#B6A9D6");
  assert.equal(folderColour("Ideas"), "#D6A9C2");
  assert.equal(folderColour("Proyectos"), "#A3C79A");
  assert.equal(folderColour("Finanzas"), "#D6CB8F");
  assert.equal(folderColour("Trabajo"), "#A9C0C6");
});

test("any other folder takes an extra colour fixed by its name alone", () => {
  const colour = folderColour("Viajes");
  assert.match(colour, /^#[0-9A-F]{6}$/);
  assert.equal(folderColour("Viajes"), colour);
  assert.notEqual(colour, folderColour("Equipos"));
});

test("a subfolder wears its top folder's colour", () => {
  assert.equal(folderColour("Compras/Teclado"), "#D9B98A");
  assert.equal(folderColour("Viajes/Japón"), folderColour("Viajes"));
});

test("a name the object prototype carries is an ordinary folder", () => {
  for (const name of ["constructor", "toString", "__proto__"]) assert.match(folderColour(name), /^#[0-9A-F]{6}$/);
});
