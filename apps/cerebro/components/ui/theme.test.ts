import assert from "node:assert/strict";
import { test } from "node:test";

import { assignFolderColours, ROOT_COLOUR } from "./theme";

test("the named folders and the root keep their colours", () => {
  const colours = assignFolderColours([
    { path: "", createdAt: 1 },
    { path: "Equipos", createdAt: 2 },
    { path: "Personal", createdAt: 3 },
    { path: "Compras", createdAt: 4 },
    { path: "Diario", createdAt: 5 },
  ]);
  assert.equal(colours.get(""), ROOT_COLOUR);
  assert.equal(colours.get("Equipos"), "#5EEAD4");
  assert.equal(colours.get("Personal"), "#7DB2FF");
  assert.equal(colours.get("Compras"), "#FDBA74");
  assert.equal(colours.get("Diario"), "#C4B5FD");
});

test("any other folder takes the next extra colour by creation order, whatever the list's order", () => {
  const colours = assignFolderColours([
    { path: "Viajes", createdAt: "2026-03-01" },
    { path: "Cocina", createdAt: "2026-01-01" },
    { path: "Equipos", createdAt: "2026-02-01" },
  ]);
  assert.equal(colours.get("Cocina"), "#F9A8D4");
  assert.equal(colours.get("Viajes"), "#86EFAC");
});

test("a subfolder wears its top folder's colour", () => {
  const colours = assignFolderColours([
    { path: "Compras/Teclado", createdAt: 1 },
    { path: "Viajes/Japón", createdAt: 2 },
    { path: "Viajes", createdAt: 3 },
  ]);
  assert.equal(colours.get("Compras/Teclado"), "#FDBA74");
  assert.equal(colours.get("Viajes/Japón"), colours.get("Viajes"));
});

test("a colour already given does not move when a newer folder arrives", () => {
  const before = assignFolderColours([{ path: "Cocina", createdAt: 1 }]);
  const after = assignFolderColours([
    { path: "Cocina", createdAt: 1 },
    { path: "Viajes", createdAt: 2 },
  ]);
  assert.equal(after.get("Cocina"), before.get("Cocina"));
});
