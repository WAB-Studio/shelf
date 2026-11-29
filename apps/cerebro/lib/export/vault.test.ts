import assert from "node:assert/strict";
import { test } from "node:test";

import { vaultCounts, vaultFiles } from "./vault";

test("a note in the root is `Título.md`, in a folder `Carpeta/Título.md`", () => {
  const files = vaultFiles([
    { folder: "", title: "Perfil", body: "x" },
    { folder: "Equipos", title: "Teclado", body: "y" },
  ]);
  assert.deepEqual(files.map((file) => file.path), ["Perfil.md", "Equipos/Teclado.md"]);
});

test("a nested folder keeps its path", () => {
  const [file] = vaultFiles([{ folder: "Compras/Teclado", title: "Switches", body: "" }]);
  assert.equal(file.path, "Compras/Teclado/Switches.md");
});

test("accents stay in the path and the body is UTF-8 exactly as stored", () => {
  const body = "# Café\r\n\n[[Perfil|yo]] ñ 😀\n  trailing  \n";
  const [file] = vaultFiles([{ folder: "Diario", title: "Café", body }]);
  assert.equal(file.path, "Diario/Café.md");
  assert.deepEqual(file.data, new Uint8Array(Buffer.from(body, "utf8")));
});

test("an empty body is an empty file", () => {
  assert.equal(vaultFiles([{ folder: "", title: "Vacía", body: "" }])[0].data.length, 0);
});

test("titles that differ only in case never share a path", () => {
  const files = vaultFiles([
    { folder: "", title: "Perfil", body: "a" },
    { folder: "", title: "perfil", body: "b" },
    { folder: "Otra", title: "perfil", body: "c" },
  ]);
  assert.deepEqual(files.map((file) => file.path), ["Perfil.md", "perfil (2).md", "Otra/perfil.md"]);
});

test("accents are not case: Café and Cafe keep their own names", () => {
  const files = vaultFiles([
    { folder: "", title: "Café", body: "" },
    { folder: "", title: "Cafe", body: "" },
  ]);
  assert.deepEqual(files.map((file) => file.path), ["Café.md", "Cafe.md"]);
});

test("counts: every note, and the folders that hold one, the root apart", () => {
  assert.deepEqual(vaultCounts(["", "Equipos", "Equipos", "Compras/Teclado"]), { notes: 4, folders: 2 });
  assert.deepEqual(vaultCounts([]), { notes: 0, folders: 0 });
});
