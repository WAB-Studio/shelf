import assert from "node:assert/strict";
import { test } from "node:test";

import { folderColour, ROOT_COLOUR } from "./theme";

test("the named folders and the root keep their colours", () => {
  assert.equal(folderColour(""), ROOT_COLOUR);
  assert.equal(folderColour("Equipos"), "#5EEAD4");
  assert.equal(folderColour("Personal"), "#7DB2FF");
  assert.equal(folderColour("Compras"), "#FDBA74");
  assert.equal(folderColour("Diario"), "#C4B5FD");
  assert.equal(folderColour("Ideas"), "#F9A8D4");
  assert.equal(folderColour("Proyectos"), "#86EFAC");
  assert.equal(folderColour("Finanzas"), "#FDE047");
  assert.equal(folderColour("Trabajo"), "#67E8F9");
});

test("any other folder takes an extra colour fixed by its name alone", () => {
  const colour = folderColour("Viajes");
  assert.match(colour, /^#[0-9A-F]{6}$/);
  assert.equal(folderColour("Viajes"), colour);
  assert.notEqual(colour, folderColour("Equipos"));
});

test("a subfolder wears its top folder's colour", () => {
  assert.equal(folderColour("Compras/Teclado"), "#FDBA74");
  assert.equal(folderColour("Viajes/Japón"), folderColour("Viajes"));
});

test("a name the object prototype carries is an ordinary folder", () => {
  for (const name of ["constructor", "toString", "__proto__"]) assert.match(folderColour(name), /^#[0-9A-F]{6}$/);
});
