import assert from "node:assert/strict";
import { test } from "node:test";

import { blobs, type Island, islands, layout, pointRadius, type Positions, positionsSchema, savedPlace, stampPositions } from "./layout";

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

test("a saved map whose folder gains notes still has no two islands meeting", () => {
  const first = layout({ nodes, edges });
  const added = ["a", "b", "c"].map((id) => ({ id, folder: "Equipos" }));
  const grown = [...nodes, ...added];
  const more = [...edges, { from: "a", to: "n0" }, { from: "b", to: "n1" }, { from: "c", to: "a" }];
  assert.equal(separate({ nodes: grown, edges: more, saved: first }), 2);
  // A folder crowded against its neighbour: the note stays put, the folders do not meet.
  const crowded = Object.fromEntries(nodes.map((node, i) => [node.id, { x: (i % 6) * 40, y: i < 6 ? 0 : 60 }]));
  assert.equal(separate({ nodes: grown, edges: more, saved: crowded }), 2);
});

test("a new note in a saved folder starts toward the notes it links to elsewhere", () => {
  const saved = { n0: { x: 0, y: 0 }, n1: { x: 80, y: 0 }, n2: { x: 40, y: 60 }, n6: { x: 1000, y: 0 } };
  const known = [nodes[0], nodes[1], nodes[2], nodes[6], { id: "fresh", folder: "Equipos" }];
  const at = layout({ nodes: known, edges: [{ from: "fresh", to: "n6" }], saved });
  assert.ok(dist(at.fresh, saved.n6) < dist({ x: 40, y: 20 }, saved.n6));
});

test("a new folder is packed beside the notes it links to", () => {
  const saved = { n0: { x: 0, y: 0 }, n6: { x: 2000, y: 0 } };
  const known = [nodes[0], nodes[6], { id: "new", folder: "Compras" }];
  const at = layout({ nodes: known, edges: [{ from: "new", to: "n6" }], saved });
  assert.ok(dist(at.new, saved.n6) < dist(at.new, saved.n0));
});

test("two hundred folders are laid out apart and fast", () => {
  const many = Array.from({ length: 400 }, (_, i) => ({ id: `n${i}`, folder: `Carpeta ${i % 200}` }));
  const started = performance.now();
  const at = layout({ nodes: many, edges: [] });
  assert.ok(performance.now() - started < 2000);
  assert.equal(islands(many, at).length, 200);
});

test("each folder is one soft blob that holds its points and has no long straight edge", () => {
  const at = layout({ nodes, edges });
  const found = blobs(nodes, at);
  assert.deepEqual(found.map((blob) => [blob.folder, blob.outlines.length, blob.count]).sort(), [["Diario", 1, 6], ["Equipos", 1, 6]]);
  const inside = (outline: { x: number; y: number }[], p: { x: number; y: number }) =>
    outline.reduce((odd, a, i) => {
      const b = outline[(i + 1) % outline.length];
      return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd;
    }, false);
  for (const node of nodes) assert.ok(inside(found.find((blob) => blob.folder === node.folder)!.outlines[0], at[node.id]));
  for (const blob of found) for (const outline of blob.outlines) outline.forEach((p, i) => assert.ok(dist(p, outline[(i + 1) % outline.length]) < 20));
});

test("a portrait canvas arranges the folders taller than a landscape one", () => {
  const many = Array.from({ length: 36 }, (_, i) => ({ id: `n${i}`, folder: `Carpeta ${i % 9}` }));
  const span = (aspect: number) => {
    const at = layout({ nodes: many, edges: [], aspect });
    const ys = Object.values(at).map((p) => p.y);
    const xs = Object.values(at).map((p) => p.x);
    return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
  };
  assert.ok(span(0.55) < span(1.6));
});

test("only a place saved by the current layout, in the note's current folder, is trusted", () => {
  const stamped = { ...stampPositions({ a: { x: 1, y: 2 } }).a, f: "Trabajo" };
  assert.deepEqual(savedPlace(stamped, "Trabajo"), { x: 1, y: 2 });
  assert.equal(savedPlace(stamped, "Proyectos"), null);
  assert.equal(savedPlace({ x: 1, y: 2 }, "Trabajo"), null);
  assert.equal(savedPlace({ ...stamped, v: stamped.v - 1 }, "Trabajo"), null);
});

test("the saved positions schema takes note ids and finite numbers only", () => {
  const id = "0b0e1300-0000-4000-8000-000000000000";
  assert.ok(positionsSchema.safeParse({ [id]: { x: 1, y: -2.5 } }).success);
  assert.ok(!positionsSchema.safeParse({ "pending:x": { x: 1, y: 2 } }).success);
  assert.ok(!positionsSchema.safeParse({ [id]: { x: Infinity, y: 2 } }).success);
});

test("no point lies over another, a point dropped on a saved one included", () => {
  // A hub with many links is drawn large; a note dropped right on it and a new note beside both.
  const hubNodes = [{ id: "hub", folder: "Diario" }, ...Array.from({ length: 8 }, (_, i) => ({ id: `d${i}`, folder: "Diario" }))];
  const hubEdges = hubNodes.slice(1).map((node) => ({ from: "hub", to: node.id }));
  const saved = { hub: { x: 0, y: 0 }, d0: { x: 3, y: 2 } };
  const at = layout({ nodes: hubNodes, edges: hubEdges, saved });
  const degree = (id: string) => hubEdges.filter((edge) => edge.from === id || edge.to === id).length;
  for (const a of hubNodes) {
    for (const b of hubNodes) {
      if (a.id >= b.id) continue;
      assert.ok(dist(at[a.id], at[b.id]) >= pointRadius(degree(a.id)) + pointRadius(degree(b.id)), `${a.id} and ${b.id} touch`);
    }
  }
});

// The shape of a real map: a hub in «Proyectos» and one note in each project's folder, a client with its own subfolders.
const NESTED = [
  ["Proyectos", ["Proyectos", "Nodex", "Turno", "Shelf", "HomeFund", "WordBook", "TimeLog"]],
  ["Proyectos/Turno", ["Turno app"]],
  ["Proyectos/Shelf", ["Shelf app"]],
  ["Proyectos/HomeFund", ["HomeFund app", "HomeFund fondo"]],
  ["Trabajo/Iridian", ["Iridian"]],
  ["Trabajo/Iridian/EdNet", ["EdNet a", "EdNet b"]],
  ["Trabajo/Iridian/Heel", ["Heel a"]],
  ["Trabajo/Iridian/Promos", ["Promos a"]],
  ["Personal", ["Perfil", "Salud"]],
  ["Diario", ["d1", "d2", "d3"]],
] as const;
const nested = NESTED.flatMap(([folder, titles]) => titles.map((title) => ({ id: `${folder}|${title}`, folder })));
const nestedEdges = nested.flatMap((node, i) => (i % 4 === 0 && i + 5 < nested.length ? [{ from: node.id, to: nested[i + 5].id }] : []));

const insideOf = (outline: { x: number; y: number }[], p: { x: number; y: number }) =>
  outline.reduce((odd, a, i) => {
    const b = outline[(i + 1) % outline.length];
    return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd;
  }, false);

test("a subfolder's points lie inside its top-level island and top-level islands do not meet", () => {
  const at = layout({ nodes: nested, edges: nestedEdges });
  const found = islands(nested, at);
  assert.deepEqual(found.map((island) => island.folder).sort(), ["Diario", "Personal", "Proyectos", "Trabajo"]);
  for (const node of nested) {
    const island = found.find((candidate) => candidate.folder === node.folder.split("/")[0])!;
    assert.ok(((at[node.id].x - island.cx) / island.rx) ** 2 + ((at[node.id].y - island.cy) / island.ry) ** 2 <= 1, node.id);
  }
  assert.equal(separate({ nodes: nested, edges: nestedEdges }), 4);
});

test("sibling subfolders stay apart and each one's blob sits inside its parent's", () => {
  const at = layout({ nodes: nested, edges: nestedEdges });
  const found = blobs(nested, at);
  assert.deepEqual(found.filter((blob) => blob.depth === 0).map((blob) => blob.folder).sort(), ["Diario", "Personal", "Proyectos", "Trabajo"]);
  const byFolder = (folder: string) => found.find((blob) => blob.folder === folder)!;
  assert.equal(byFolder("Trabajo/Iridian/EdNet").depth, 2);
  assert.equal(byFolder("Trabajo/Iridian").depth, 1);
  for (const blob of found.filter((b) => b.depth > 0)) {
    const parent = byFolder(blob.folder.split("/").slice(0, -1).join("/") || blob.folder) ?? byFolder(blob.folder.split("/")[0]);
    for (const node of nested.filter((n) => n.folder === blob.folder)) {
      assert.ok(insideOf(blob.outlines[0], at[node.id]), `${node.id} in its blob`);
      assert.ok(parent.outlines.some((outline) => insideOf(outline, at[node.id])), `${node.id} in its parent's blob`);
      for (const other of found.filter((b) => b.depth === blob.depth && b !== blob && b.folder.startsWith(blob.folder.split("/").slice(0, -1).join("/") + "/"))) {
        assert.ok(!other.outlines.some((outline) => insideOf(outline, at[node.id])), `${node.id} is inside ${other.folder}`);
      }
    }
  }
});

test("a saved map from an older layout is laid out again", () => {
  assert.equal(savedPlace({ x: 1, y: 2, v: 4, f: "Diario" }, "Diario"), null);
});

// A work folder of dated notes and a folder of projects, one link between them.
const dated = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, folder: i < 14 ? "Trabajo/Cliente/Reuniones" : "Trabajo/Cliente/Soporte" }));
const others = Array.from({ length: 10 }, (_, i) => ({ id: `o${i}`, folder: "Proyectos" }));
const meetingNodes = [...dated, ...others];
const meetingEdges = [
  ...dated.map((note, i) => ({ from: note.id, to: dated[(i + 1) % 20].id })),
  ...others.map((note, i) => ({ from: note.id, to: others[(i + 1) % 10].id })),
  { from: "m0", to: "o3" },
];

test("a folder's blob stays compact when one of its notes was left far away", () => {
  const at = layout({ nodes: meetingNodes, edges: meetingEdges });
  // A note dropped far from its folder, beside another island.
  const moved: Positions = { ...at, m0: { x: at.o3.x, y: at.o3.y - 200 } };
  const blob = blobs(meetingNodes, moved).find((b) => b.folder === "Trabajo/Cliente/Reuniones")!;
  const rest = dated.slice(1, 14).map((note) => moved[note.id]);
  const span = Math.max(...rest.flatMap((a) => rest.map((b) => dist(a, b))));
  // The far note has a blob of its own; the main one is no wider than the notes it holds plus a margin.
  assert.ok(blob.outlines.length >= 2);
  const main = blob.outlines.reduce((a, b) => (a.length > b.length ? a : b));
  const reach = main.reduce((far, a) => main.reduce((most, b) => Math.max(most, dist(a, b)), far), 0);
  assert.ok(reach < span + 2 * 74 + 150, `blob spans ${Math.round(reach)} for notes spanning ${Math.round(span)}`);
});

test("a parent's blob is one piece holding its subfolders' blobs, side by side, whatever the depth", () => {
  const notes = [
    ...["Coati", "Corresur"].flatMap((client) => Array.from({ length: 4 }, (_, i) => ({ id: `${client}${i}`, folder: `TechSed/${client}` }))),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `deep${i}`, folder: "TechSed/Corresur/Actas" })),
    ...Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, folder: "Proyectos" })),
  ];
  const links = notes.flatMap((note, i) => (i > 0 && notes[i - 1].folder === note.folder ? [{ from: notes[i - 1].id, to: note.id }] : []));
  const at = layout({ nodes: notes, edges: links });
  const found = blobs(notes, at);
  const blob = (folder: string) => found.find((b) => b.folder === folder)!;
  assert.equal(blob("TechSed").outlines.length, 1);
  for (const [parent, kid] of [["TechSed", "TechSed/Coati"], ["TechSed", "TechSed/Corresur"], ["TechSed/Corresur", "TechSed/Corresur/Actas"]]) {
    for (const p of blob(kid).outlines.flat()) assert.ok(insideOf(blob(parent).outlines[0], p), `${kid} leaves ${parent}`);
  }
  for (const note of notes.filter((n) => n.folder === "TechSed/Coati")) assert.ok(!blob("TechSed/Corresur").outlines.some((outline) => insideOf(outline, at[note.id])));
});
