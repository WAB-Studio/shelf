import type { BoundingBox12, Core, NodeSingular } from "cytoscape";

// RC-101: fCoSE leaves sibling folders with no links between them far apart, so a parent's outline wraps empty space.
// After the layout, each group of siblings slides in toward its middle, a step at a time, until they almost touch.

const GAP = 44;
const ROUNDS = 60;

type Box = { x1: number; y1: number; x2: number; y2: number };

const grown = (box: BoundingBox12, by: number): Box => ({ x1: box.x1 - by, y1: box.y1 - by, x2: box.x2 + by, y2: box.y2 + by });
const meet = (a: Box, b: Box) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
const shifted = (box: Box, dx: number, dy: number): Box => ({ x1: box.x1 + dx, y1: box.y1 + dy, x2: box.x2 + dx, y2: box.y2 + dy });

function packSiblings(members: NodeSingular[], still: NodeSingular[], fixed: Set<string>) {
  if (members.length + still.length < 2 || members.length === 0) return;
  const boxes = members.map((member) => grown(member.boundingBox({ includeLabels: true }), GAP / 2));
  const walls = still.map((node) => grown(node.boundingBox({ includeLabels: true }), GAP / 2));
  const all = [...boxes, ...walls];
  const middle = { x: all.reduce((sum, box) => sum + (box.x1 + box.x2) / 2, 0) / all.length, y: all.reduce((sum, box) => sum + (box.y1 + box.y2) / 2, 0) / all.length };
  const moves = members.map((member) => !fixed.has(member.id()) && member.descendants().toArray().every((node) => !fixed.has(node.id())));
  const offsets = members.map(() => ({ x: 0, y: 0 }));
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    members.forEach((_, i) => {
      if (!moves[i]) return;
      const box = boxes[i];
      const [vx, vy] = [middle.x - (box.x1 + box.x2) / 2, middle.y - (box.y1 + box.y2) / 2];
      const distance = Math.hypot(vx, vy);
      if (distance < 1) return;
      const step = Math.min(distance, Math.max(4, distance / 6));
      // Straight in if it can, else along whichever axis is still free.
      for (const [dx, dy] of [[(vx / distance) * step, (vy / distance) * step], [(vx / distance) * step, 0], [0, (vy / distance) * step]]) {
        const next = shifted(box, dx, dy);
        if (boxes.some((other, j) => j !== i && meet(next, other)) || walls.some((wall) => meet(next, wall))) continue;
        boxes[i] = next;
        offsets[i] = { x: offsets[i].x + dx, y: offsets[i].y + dy };
        moved = true;
        break;
      }
    });
    if (!moved) break;
  }
  members.forEach((member, i) => {
    (member.isParent() ? member.descendants().filter((node) => !node.isParent()) : member).shift(offsets[i]);
  });
}

/** Packs every folder's notes and subfolders toward their middle, the deepest folders first, then the top level. */
export function packMap(cy: Core, fixed: Set<string>) {
  const folders = cy.nodes(".folder").sort((a, b) => b.data("depth") - a.data("depth"));
  folders.forEach((folder) => packSiblings(folder.children(".folder").toArray() as NodeSingular[], folder.children(".note").toArray() as NodeSingular[], fixed));
  packSiblings(cy.nodes().orphans().toArray() as NodeSingular[], [], fixed);
}
