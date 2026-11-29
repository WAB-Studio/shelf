import assert from "node:assert/strict";
import { test } from "node:test";

import { type Island, islands, LAYOUT_VERSION, layout, positionsSchema, savedPointSchema } from "./layout";

const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, folder: i < 6 ? "Equipos" : "Diario" }));
// A ring inside each folder, the two rings unlinked.
const edges = nodes.map((node, i) => ({ from: node.id, to: nodes[i < 6 ? (i + 1) % 6 : 6 + ((i - 5) % 6)].id }));

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("the same seed lays out the same map", () => {
  assert.deepEqual(layout({ nodes, edges, seed: 7 }), layout({ nodes, edges, seed: 7 }));
  assert.notDeepEqual(layout({ nodes, edges, seed: 7 }), layout({ nodes, edges, seed: 8 }));
});

test("linked points end closer than unlinked ones", () => {
  const at = layout({ nodes, edges });
  const linked = new Set(edges.map((edge) => `${edge.from}|${edge.to}`));
  let near = 0;
  let nearCount = 0;
  let far = 0;
  let farCount = 0;
  for (const a of nodes) {
    for (const b of nodes) {
      if (a.id >= b.id) continue;
      if (linked.has(`${a.id}|${b.id}`) || linked.has(`${b.id}|${a.id}`)) {
        near += dist(at[a.id], at[b.id]);
        nearCount++;
      } else {
        far += dist(at[a.id], at[b.id]);
        farCount++;
      }
    }
  }
  assert.ok(near / nearCount < far / farCount);
});

test("saved positions are kept and a new note starts beside the ones it links to", () => {
  const saved = { n0: { x: 500, y: 500 }, n1: { x: 540, y: 500 } };
  const at = layout({ nodes: nodes.slice(0, 3), edges: [{ from: "n2", to: "n0" }, { from: "n2", to: "n1" }], saved });
  assert.deepEqual(at.n0, saved.n0);
  assert.deepEqual(at.n1, saved.n1);
  assert.ok(dist(at.n2, { x: 520, y: 500 }) < 150);
});

test("with every position saved nothing moves", () => {
  const first = layout({ nodes, edges });
  assert.deepEqual(layout({ nodes, edges, saved: first }), first);
});

test("an island's ellipse contains every point of its folder", () => {
  const at = layout({ nodes, edges });
  const found = islands(nodes, at);
  assert.deepEqual(found.map((island) => island.folder).sort(), ["Diario", "Equipos"]);
  for (const node of nodes) {
    const island = found.find((candidate) => candidate.folder === node.folder)!;
    const inside = ((at[node.id].x - island.cx) / island.rx) ** 2 + ((at[node.id].y - island.cy) / island.ry) ** 2;
    assert.ok(inside <= 1);
  }
});

test("a pending link has no island", () => {
  assert.deepEqual(islands([{ id: "p", folder: null }], { p: { x: 0, y: 0 } }), []);
});

// Two ellipses meet when a point of either one's edge lies inside the other.
const meet = (a: Island, b: Island) => {
  const inside = (from: Island, to: Island) =>
    Array.from({ length: 360 }, (_, deg) => {
      const angle = (deg * Math.PI) / 180;
      return ((from.cx + from.rx * Math.cos(angle) - to.cx) / to.rx) ** 2 + ((from.cy + from.ry * Math.sin(angle) - to.cy) / to.ry) ** 2 < 1;
    }).some(Boolean);
  return inside(a, b) || inside(b, a);
};

const separate = (input: Parameters<typeof layout>[0]) => {
  const found = islands(input.nodes, layout(input));
  for (const a of found) for (const b of found) assert.ok(a.folder >= b.folder || !meet(a, b), `${a.folder} meets ${b.folder}`);
  return found.length;
};

test("no two islands meet, for a map like the live one", () => {
  const folders = ["Diario", "Equipos", "Compras", "Personal", "Proyectos", ""];
  const live = [2, 2, 1, 1, 1, 1].flatMap((n, f) => Array.from({ length: n }, (_, k) => ({ id: `${f}-${k}`, folder: folders[f] })));
  // Links cross folders, as the live ones do; they must not drag a folder into another.
  const crossing = live.map((node, i) => ({ from: node.id, to: live[(i * 3 + 1) % live.length].id })).filter((edge) => edge.from !== edge.to);
  assert.equal(separate({ nodes: live, edges: crossing }), 6);
});

test("no two islands meet across many folders and links", () => {
  const many = Array.from({ length: 600 }, (_, i) => ({ id: `n${i}`, folder: `Carpeta ${i % 13}` }));
  const edges = many.map((node, i) => ({ from: node.id, to: many[(i * 7 + 3) % many.length].id })).filter((edge) => edge.from !== edge.to);
  assert.equal(separate({ nodes: many, edges }), 13);
});

test("a pending link lands outside every island", () => {
  const withPending = [...nodes, { id: "p", folder: null }];
  const at = layout({ nodes: withPending, edges: [{ from: "n0", to: "p" }, { from: "n7", to: "p" }] });
  for (const island of islands(withPending, at)) assert.ok(((at.p.x - island.cx) / island.rx) ** 2 + ((at.p.y - island.cy) / island.ry) ** 2 >= 1);
});

test("only a place saved by the current layout is trusted", () => {
  assert.ok(savedPointSchema.safeParse({ x: 1, y: 2, v: LAYOUT_VERSION }).success);
  assert.ok(!savedPointSchema.safeParse({ x: 1, y: 2 }).success);
  assert.ok(!savedPointSchema.safeParse({ x: 1, y: 2, v: LAYOUT_VERSION - 1 }).success);
});

test("the saved positions schema takes note ids and finite numbers only", () => {
  const id = "0b0e1300-0000-4000-8000-000000000000";
  assert.ok(positionsSchema.safeParse({ [id]: { x: 1, y: -2.5 } }).success);
  assert.ok(!positionsSchema.safeParse({ "pending:x": { x: 1, y: 2 } }).success);
  assert.ok(!positionsSchema.safeParse({ [id]: { x: Infinity, y: 2 } }).success);
});
