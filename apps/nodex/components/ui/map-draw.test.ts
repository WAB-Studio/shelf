import assert from "node:assert/strict";
import { test } from "node:test";

import { buildGraph } from "@/lib/map/graph";
import { blobs, layout } from "@/lib/map/layout";
import { bundleWidth, clipTitle, islandBundles, fitView, islandName, mapInsets, placeLabels, pointAlpha, type Scene, titleLimit } from "./map-draw";

// A person's real map: twelve notes in seven folders; «doble corchete» is a note not written yet.
const NOTES = [
  ["_CLAUDE", "", ["doble corchete"]],
  ["2026-11-28", "Diario", ["Teclado Womier RD75", "Switches para el RD75", "PC de escritorio"]],
  ["2026-11-29", "Diario", ["Teclado Womier RD75", "Plan paneles solares", "Mudanza a la casa de mamá"]],
  ["Nodex (app)", "Proyectos", ["Inicio", "_CLAUDE"]],
  ["Inicio", "", ["Perfil", "Teclado Womier RD75", "PC de escritorio", "Switches para el RD75", "2026-11-28"]],
  ["Mudanza a la casa de mamá", "Proyectos", ["Plan paneles solares", "Reglas de finanzas"]],
  ["PC de escritorio", "Equipos", ["Teclado Womier RD75", "Inicio"]],
  ["Perfil", "Personal", ["PC de escritorio", "Inicio"]],
  ["Plan paneles solares", "Proyectos", ["Mudanza a la casa de mamá", "Reglas de finanzas"]],
  ["Reglas de finanzas", "Finanzas", []],
  ["Switches para el RD75", "Compras", ["Teclado Womier RD75", "Inicio"]],
  ["Teclado Womier RD75", "Equipos", ["PC de escritorio", "Switches para el RD75", "Inicio"]],
] as const;

const graph = buildGraph(NOTES.map(([title, folder, links], i) => ({ id: `id-${i}`, title, folder, linkTargets: [...links], lead: "", savedAt: "", savedFrom: "" })));
const positions = layout({ nodes: graph.nodes, edges: graph.edges });
const ctx = { font: "", letterSpacing: "", measureText: (text: string) => ({ width: text.length * 7 }) } as unknown as CanvasRenderingContext2D;

const scene = (width: number, height: number, selectedId: string | null = null): Scene => ({
  nodes: graph.nodes,
  edges: graph.edges,
  positions,
  selectedId,
  groups: true,
  view: fitView(graph.nodes, positions, width, height, mapInsets(width)),
  width,
  height,
  compact: width < 700,
  fonts: { sans: "sans", display: "display" },
  rootName: "Raíz",
});

for (const [name, width, height] of [["laptop", 1200, 800], ["phone", 390, 700]] as const) {
  test(`on a ${name} the most linked note is named, a crowded title is skipped and the rest still show`, () => {
    const s = scene(width, height);
    const { titles, groups } = placeLabels(ctx, s, new Set());
    const named = new Set(titles.map((t) => t.node.title));
    const ranked = [...graph.nodes].sort((a, b) => b.degree - a.degree);
    assert.ok(named.has(ranked[0].title), "the most linked note has its title");
    if (name === "laptop") assert.ok(named.has("Plan paneles solares"));
    assert.ok(titles.length >= 4);
    assert.equal(groups.length, 7);
    // Every label sits inside the free area, clear of the panels.
    const inset = mapInsets(width);
    for (const t of titles) assert.ok(t.x > inset.left && t.x < width - inset.right && t.y > inset.top - 20 && t.y < height - inset.bottom, t.text);
    for (const g of groups) assert.ok(g.x > inset.left && g.x < width - inset.right && g.y > inset.top - 20 - 12, g.text);
  });
}

test("an island is named by its last path segment and a long title is clipped", () => {
  assert.equal(islandName("Trabajo/Iridian/EdNet", "Raíz"), "EDNET");
  assert.equal(islandName("", "Raíz"), "RAÍZ");
  assert.equal(clipTitle("corto"), "corto");
  const clipped = clipTitle("Ángela - dónde estudiar diseño gráfico y plan de trabajo");
  assert.ok(clipped.length <= 32 && clipped.endsWith("…"));
});

test("a title is named beside a note even when the map is zoomed out, up to the cap", () => {
  const s = { ...scene(1200, 800), view: { x: 600, y: 400, k: 0.3 } };
  const { titles } = placeLabels(ctx, s, new Set());
  assert.ok(titles.length > 0 && titles.length <= 12);
});

test("a selected long title is clipped on the canvas", () => {
  const long = graph.nodes.find((n) => n.title.length > 32) ?? { ...graph.nodes[0], title: "x".repeat(80) };
  const s = scene(1200, 800, long.id);
  const { titles } = placeLabels(ctx, { ...s, nodes: [long], positions: { [long.id]: { x: 0, y: 0 } }, view: { x: 600, y: 400, k: 1 } }, new Set());
  assert.ok(titles[0].text.length <= 32);
});

test("the fit fills the canvas and a one-note map is not blown up", () => {
  const view = fitView(graph.nodes, positions, 1200, 800);
  const edge = blobs(graph.nodes, positions).flatMap((b) => b.outlines.flat());
  const [left, right] = [Math.min(...edge.map((p) => p.x)) * view.k + view.x, Math.max(...edge.map((p) => p.x)) * view.k + view.x];
  const [top, bottom] = [Math.min(...edge.map((p) => p.y)) * view.k + view.y, Math.max(...edge.map((p) => p.y)) * view.k + view.y];
  assert.ok(left >= 0 && right <= 1200 && top >= 0 && bottom <= 800);
  assert.ok(Math.max((right - left) / 1200, (bottom - top) / 800) > 0.85);
  const one = [{ ...graph.nodes[0] }];
  assert.ok(fitView(one, { [one[0].id]: { x: 0, y: 0 } }, 1200, 800).k <= 1.2);
});

test("the diary is drawn dim by default and stands out only beside the selected note", () => {
  assert.equal(pointAlpha("Diario", false, null), 0.3);
  assert.equal(pointAlpha("Diario/2026", false, "x"), 0.3);
  assert.equal(pointAlpha("Diario", true, "x"), 1);
  assert.equal(pointAlpha("Equipos", false, null), 1);
  assert.equal(pointAlpha("Equipos", false, "x"), 0.5);
});

test("more titles are named as the zoom grows, fewer on a phone", () => {
  assert.ok(titleLimit(1, false) < titleLimit(2, false) && titleLimit(2, false) < titleLimit(4, false));
  assert.ok(titleLimit(1, true) < titleLimit(1, false));
});

test("links between two islands become one bundle that counts them; links inside an island make none", () => {
  const bundles = islandBundles(graph.nodes, graph.edges, positions);
  const key = (b: { from: string; to: string }) => [b.from, b.to].sort().join("|");
  const keys = bundles.map(key);
  assert.equal(new Set(keys).size, keys.length, "one bundle per pair of islands");
  assert.ok(bundles.every((bundle) => bundle.from !== bundle.to));
  const crossing = graph.edges.filter((edge) => {
    const island = (id: string) => (graph.nodes.find((node) => node.id === id)?.folder ?? "").split("/")[0];
    return island(edge.from) !== island(edge.to);
  });
  assert.equal(bundles.reduce((sum, bundle) => sum + bundle.count, 0), crossing.length);
  const equipos = bundles.find((bundle) => key(bundle) === "|Equipos");
  assert.ok(equipos && equipos.count >= 2, "the root and Equipos share several links");
});

test("a bundle widens with its links and stops at 9", () => {
  assert.ok(bundleWidth(1) < bundleWidth(4));
  assert.equal(bundleWidth(10_000), 9);
});
