import assert from "node:assert/strict";
import { test } from "node:test";

import { folderId, mapElements } from "./elements";
import { SHAPE_A, SHAPE_B, shapeRows } from "./fixtures/shapes";
import { buildGraph } from "./graph";

const elementsOf = (shape: typeof SHAPE_B) => {
  const graph = buildGraph(shapeRows(shape));
  const elements = mapElements(graph.nodes, graph.edges, "Raíz");
  const nodes = new Map(elements.flatMap((element) => (element.group === "nodes" ? [[element.data.id, element.data] as const] : [])));
  return { graph, elements, nodes };
};

test("each note sits in its folder's outline, outlines nest by path, and only written notes are drawn", () => {
  const { graph, elements, nodes } = elementsOf(SHAPE_B);
  const journal = graph.nodes.find((node) => node.folder === "Journal")!;
  assert.equal(nodes.get(journal.id)?.parent, folderId("Journal"));
  const c4 = graph.nodes.find((node) => node.folder === "Work/Client/C4")!;
  assert.equal(nodes.get(c4.id)?.parent, folderId("Work/Client/C4"));
  assert.equal(nodes.get(folderId("Work/Client/C4"))?.parent, folderId("Work/Client"));
  // «Work» holds nothing but «Client»: one outline carries both names.
  assert.equal(nodes.get(folderId("Work/Client"))?.parent, undefined);
  assert.equal(nodes.get(folderId("Work/Client"))?.label, "WORK / CLIENT");
  assert.equal(nodes.has(folderId("Work")), false);
  assert.equal(nodes.get(folderId("Projects"))?.parent, undefined);
  // Every parent is drawn, every note is a written one and every line joins two drawn notes.
  for (const data of nodes.values()) if ("parent" in data && data.parent) assert.ok(nodes.has(data.parent));
  assert.equal([...nodes.values()].filter((data) => !data.id.startsWith("folder:")).length, graph.nodes.length);
  const { elements: pending, nodes: pendingNodes } = elementsOf(SHAPE_A);
  assert.equal(pending.filter((element) => element.group === "edges").length, 0);
  assert.equal(pendingNodes.size - [...pendingNodes.keys()].filter((id) => id.startsWith("folder:")).length, 22);
  for (const element of elements) if (element.group === "edges") assert.ok(nodes.has(element.data.source) && nodes.has(element.data.target));
});

test("a folder with one note and no subfolders has no outline: its note joins the folder above", () => {
  const { graph, nodes } = elementsOf(SHAPE_B);
  for (const leaf of ["Projects/P1", "Projects/P10", "Work/Client/C1", "Ideas"]) assert.equal(nodes.has(folderId(leaf)), false, leaf);
  const p1 = graph.nodes.find((node) => node.folder === "Projects/P1")!;
  assert.equal(nodes.get(p1.id)?.parent, folderId("Projects"));
  const ideas = graph.nodes.find((node) => node.folder === "Ideas")!;
  assert.equal(nodes.get(ideas.id)?.parent, folderId(""));
  const { graph: a, nodes: aNodes } = elementsOf(SHAPE_A);
  const gamma = a.nodes.find((node) => node.folder === "Acme/Beta/Gamma")!;
  assert.equal(aNodes.get(gamma.id)?.parent, folderId("Acme/Beta"));
  assert.equal(aNodes.has(folderId("Acme/Beta/Gamma")), false);
});
