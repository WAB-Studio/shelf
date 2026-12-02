import assert from "node:assert/strict";
import { test } from "node:test";

import { buildGraph, folderCounts, pendingId, type NoteRow } from "./graph";

const row = (id: string, title: string, linkTargets: string[] = [], folder = ""): NoteRow => ({ id, title, folder, linkTargets, lead: "", savedAt: "2026-11-28T10:00:00Z", savedFrom: "web" });

test("a link matches a title whatever its case, and counts both ways", () => {
  const graph = buildGraph([row("a", "Inicio", ["perfil"]), row("b", "Perfil", ["INICIO"])]);
  assert.equal(graph.edges.length, 1);
  const [a, b] = graph.nodes;
  assert.deepEqual([a.outCount, a.inCount, a.degree], [1, 1, 1]);
  assert.deepEqual(a.neighbours, ["b"]);
  assert.deepEqual(b.neighbours, ["a"]);
});

test("a title no note carries becomes one pending node, however many link to it", () => {
  const graph = buildGraph([row("a", "A", ["Falta"]), row("b", "B", ["falta"])]);
  const pending = graph.nodes.filter((node) => node.folder === null);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, pendingId("Falta"));
  assert.equal(pending[0].title, "Falta");
  assert.equal(pending[0].inCount, 2);
  assert.equal(graph.pending, 1);
  assert.ok(graph.edges.every((edge) => edge.pending));
});

test("a note linking to itself draws no line", () => {
  const graph = buildGraph([row("a", "A", ["a"])]);
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.nodes[0].degree, 0);
});

test("over the cap the most connected stay and the count left out is said", () => {
  const rows = [row("hub", "Hub"), ...["x", "y", "z"].map((id) => row(id, id.toUpperCase(), ["Hub"])), row("lone", "Lone"), row("lone2", "Lone2")];
  const graph = buildGraph(rows, 4);
  assert.equal(graph.leftOut, 2);
  assert.deepEqual(graph.nodes.map((node) => node.id).sort(), ["hub", "x", "y", "z"]);
  assert.equal(buildGraph(rows, 10).leftOut, 0);
});

test("a note the cap dropped is no pending link and draws no line", () => {
  const rows = [row("hub", "Hub", ["Lone"]), ...[["x", "Y"], ["y", "Z"], ["z", "X"]].map(([id, next]) => row(id, id.toUpperCase(), ["Hub", next])), row("lone", "Lone")];
  const graph = buildGraph(rows, 4);
  assert.equal(graph.leftOut, 1);
  assert.equal(graph.pending, 0);
  assert.ok(graph.edges.every((edge) => edge.from !== "lone" && edge.to !== "lone"));
});

test("the legend counts live notes per folder and skips pending links", () => {
  const graph = buildGraph([row("a", "A", ["Falta"], "Equipos"), row("b", "B", [], "Equipos"), row("c", "C")]);
  assert.deepEqual(folderCounts(graph.nodes), [
    { folder: "", count: 1 },
    { folder: "Equipos", count: 2 },
  ]);
});
