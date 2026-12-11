import { z } from "zod";

// RC-34: a force layout written here, no library. Pure and seeded, so a run repeats.
export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

const pointSchema = z.object({ x: z.number(), y: z.number() });
// A place saved by the current algorithm carries its version; one saved before has none and is laid out again.
const LAYOUT_VERSION = 5;
// The server stamps each saved place with the note's folder (`f`, app/actions/save-layout.ts).
const savedPointSchema = pointSchema.extend({ v: z.literal(LAYOUT_VERSION), f: z.string() });
/**
 * A saved place, when the current layout wrote it while the note was in `folder`; null otherwise. A note moved to
 * another folder is placed again beside its new folder, so its old place does not stretch the new island across the map.
 */
export function savedPlace(raw: unknown, folder: string): Point | null {
  const parsed = savedPointSchema.safeParse(raw);
  return parsed.success && parsed.data.f === folder ? { x: parsed.data.x, y: parsed.data.y } : null;
}
/** The places as they are written down, each with the layout version. */
export const stampPositions = (positions: Positions) => Object.fromEntries(Object.entries(positions).map(([id, at]) => [id, { ...at, v: LAYOUT_VERSION }]));
// The saved layout: note id to its place. One schema for the browser and the server action.
export const positionsSchema = z.record(z.uuid(), pointSchema).refine((positions) => Object.keys(positions).length <= 2500);

export type LayoutInput = {
  nodes: { id: string; folder: string | null }[];
  edges: { from: string; to: string }[];
  /** Places kept as they are; the layout moves only the notes missing from it. */
  saved?: Positions;
  /** Width over height of the canvas the map will fill: the folders are arranged to suit it. */
  aspect?: number;
  seed?: number;
  iterations?: number;
};

export type Island = { folder: string; cx: number; cy: number; rx: number; ry: number };

const LINK_LENGTH = 130;
const PUSH_RADIUS = 190;
const CELL = 100003;
const PULL = 0.1;
// A top-level island that holds subfolders is drawn with a wider blob, so it reads as one piece round its parts.
const ISLAND_PADDING = 76;
const GROUP_PADDING = 112;
const ISLAND_GAP = 90;
// A subfolder's footprint: tighter than a top-level island, since it sits inside one.
const SUB_PADDING = 52;
const SUB_GAP = 20;
// A note's title sits to the right of its point, so an island reaches this far past its points.
const LABEL_REACH = 120;
const PENDING_SPACE = 36;
// Air between two points' edges.
const POINT_GAP = 10;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLDEN = 2.39996;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
// The k-th point of a sunflower spiral about `start`, `step` apart, stretched `wide` times across and squeezed as much down.
const spiral = (start: Point, step: number, k: number, wide = 1): Point => ({ x: start.x + wide * step * Math.sqrt(k) * Math.cos(k * GOLDEN), y: start.y + (step / wide) * Math.sqrt(k) * Math.sin(k * GOLDEN) });

const mean = (points: Point[]): Point => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });

function append<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** The smallest axis-aligned ellipse about the box centre that holds every point and the title beside it, grown by `padding`. */
function islandOf(notes: Point[], padding = ISLAND_PADDING) {
  const points = [...notes, ...notes.map((p) => ({ x: p.x + LABEL_REACH, y: p.y }))];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const [hx, hy] = [Math.max((x1 - x0) / 2, 1), Math.max((y1 - y0) / 2, 1)];
  const grow = Math.max(1, ...points.map((p) => Math.hypot((p.x - cx) / hx, (p.y - cy) / hy)));
  return { cx, cy, rx: hx * grow + padding, ry: hy * grow + padding };
}

/**
 * Moves `members` (indices into `x`, `y`) but the `still` ones: they push each other apart, links pull, and
 * everything is pulled to `target`. Pushes reach only `PUSH_RADIUS`, found through a grid so 2 000 points stay cheap.
 */
function relax(x: Float64Array, y: Float64Array, members: number[], still: boolean[], links: [number, number][], target: Point, random: () => number, iterations: number) {
  const slot = new Map(members.map((id, k) => [id, k]));
  const dx = new Float64Array(members.length);
  const dy = new Float64Array(members.length);
  for (let step = 0; step < iterations; step++) {
    const alpha = Math.max(0.02, 1 - step / iterations);
    dx.fill(0);
    dy.fill(0);
    const cells = new Map<number, number[]>();
    members.forEach((id, k) => append(cells, Math.floor(x[id] / PUSH_RADIUS) * CELL + Math.floor(y[id] / PUSH_RADIUS), k));
    members.forEach((id, k) => {
      const cx = Math.floor(x[id] / PUSH_RADIUS);
      const cy = Math.floor(y[id] / PUSH_RADIUS);
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const j of cells.get(gx * CELL + gy) ?? []) {
            if (j === k) continue;
            let vx = x[id] - x[members[j]];
            let vy = y[id] - y[members[j]];
            let d = Math.hypot(vx, vy);
            if (d >= PUSH_RADIUS) continue;
            if (d < 0.01) {
              vx = random() - 0.5;
              vy = random() - 0.5;
              d = Math.hypot(vx, vy) || 1;
            }
            const push = ((PUSH_RADIUS - d) / PUSH_RADIUS) * 18 * alpha;
            dx[k] += (vx / d) * push;
            dy[k] += (vy / d) * push;
          }
        }
      }
    });
    for (const [a, b] of links) {
      const [ka, kb] = [slot.get(a)!, slot.get(b)!];
      const vx = x[b] - x[a];
      const vy = y[b] - y[a];
      const d = Math.hypot(vx, vy) || 1;
      const pull = (d - LINK_LENGTH) * 0.05 * alpha;
      dx[ka] += (vx / d) * pull;
      dy[ka] += (vy / d) * pull;
      dx[kb] -= (vx / d) * pull;
      dy[kb] -= (vy / d) * pull;
    }
    const cap = 30 * alpha + 1;
    members.forEach((id, k) => {
      if (still[id]) return;
      dx[k] += (target.x - x[id]) * PULL * alpha;
      dy[k] += (target.y - y[id]) * PULL * alpha;
      const d = Math.hypot(dx[k], dy[k]);
      const scale = d > cap ? cap / d : 1;
      x[id] += dx[k] * scale;
      y[id] += dy[k] * scale;
    });
  }
}

/** A number in [0, 1) that depends on the id alone, so a point's jitter does not change from one layout to the next. */
function unit(id: string, salt: number) {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return mulberry32(h)();
}

type Cluster = { ids: number[]; x: number; y: number; r: number; anchored: boolean; grew: boolean };

/** The folder's first path segment: the top-level island it belongs to ("" is the root). */
const topOf = (folder: string) => folder.split("/")[0];

/** Every folder path and each of its ancestors, with the notes written straight into it. */
type Branch = { path: string; own: number[]; kids: Branch[] };

/**
 * Each folder is laid out as a compact cluster of its own (links inside the folder pull, a strong pull holds it
 * to its centre). A folder's subfolders are packed together inside it, and the top-level folders are packed so no
 * two islands touch (RC-92). A new note starts beside the notes it links to: in its own folder, at the folder's edge
 * nearest the notes it links to elsewhere. A new folder is packed next to the notes it links to. A pending link
 * sits beside the notes that link it, outside every island.
 */
export function layout({ nodes, edges, saved = {}, aspect = 1, seed = 1, iterations = 150 }: LayoutInput): Positions {
  const random = mulberry32(seed);
  const count = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const fixed = nodes.map((node) => saved[node.id] !== undefined);
  nodes.forEach((node, i) => {
    if (fixed[i]) [x[i], y[i]] = [saved[node.id].x, saved[node.id].y];
  });

  const near: number[][] = nodes.map(() => []);
  const inFolder = new Map<string, [number, number][]>();
  for (const edge of edges) {
    const a = index.get(edge.from);
    const b = index.get(edge.to);
    if (a === undefined || b === undefined) continue;
    near[a].push(b);
    near[b].push(a);
    const folder = nodes[a].folder;
    if (folder !== null && folder === nodes[b].folder) append(inFolder, folder, [a, b]);
  }
  const members = new Map<string, number[]>();
  nodes.forEach((node, i) => {
    if (node.folder !== null) append(members, node.folder, i);
  });
  const place = (ids: number[]): Point[] => ids.map((i) => ({ x: x[i], y: y[i] }));

  // The folder tree: «Trabajo/Iridian/EdNet» hangs under «Trabajo/Iridian», which hangs under «Trabajo».
  const branches = new Map<string, Branch>();
  const branch = (path: string): Branch => {
    let found = branches.get(path);
    if (!found) {
      found = { path, own: members.get(path) ?? [], kids: [] };
      branches.set(path, found);
      const cut = path.lastIndexOf("/");
      if (cut >= 0) branch(path.slice(0, cut)).kids.push(found);
    }
    return found;
  };
  for (const folder of [...members.keys()].sort()) branch(folder);

  // Every folder's own notes, for the pending links to keep clear of.
  const owned: { ids: number[]; padding: number }[] = [];
  // A folder's own notes as one compact cluster; its footprint is a circle holding its island.
  const ownCluster = (folder: string, ids: number[], padding: number): Cluster => {
    owned.push({ ids, padding });
    const anchored = ids.filter((i) => fixed[i]);
    const spread = 70 * Math.sqrt(ids.length) + 30;
    const centre = anchored.length ? mean(place(anchored)) : { x: 0, y: 0 };
    for (const i of ids) {
      if (fixed[i]) continue;
      const beside = near[i].filter((j) => fixed[j] && nodes[j].folder === folder);
      const elsewhere = near[i].filter((j) => fixed[j] && nodes[j].folder !== folder);
      let base = centre;
      let jitter = spread;
      if (beside.length) [base, jitter] = [mean(place(beside)), LINK_LENGTH];
      else if (anchored.length && elsewhere.length) {
        // The saved point of the folder that lies furthest toward the notes it links to.
        const goal = mean(place(elsewhere));
        const [dx, dy] = [goal.x - centre.x, goal.y - centre.y];
        const length = Math.hypot(dx, dy) || 1;
        const edge = anchored.reduce((best, j) => {
          const along = (x[j] - centre.x) * dx + (y[j] - centre.y) * dy;
          return along > best.along ? { j, along } : best;
        }, { j: anchored[0], along: -Infinity }).j;
        base = { x: x[edge] + (dx / length) * LINK_LENGTH * 0.6, y: y[edge] + (dy / length) * LINK_LENGTH * 0.6 };
        jitter = LINK_LENGTH * 0.5;
      }
      x[i] = base.x + (random() - 0.5) * jitter;
      y[i] = base.y + (random() - 0.5) * jitter;
    }
    const grew = anchored.length < ids.length;
    if (grew) relax(x, y, ids, fixed, inFolder.get(folder) ?? [], centre, random, iterations);
    const island = islandOf(place(ids), padding);
    return { ids, x: island.cx, y: island.cy, r: Math.max(island.rx, island.ry), anchored: anchored.length > 0, grew };
  };

  const move = (cluster: Cluster, dx: number, dy: number) => {
    cluster.x += dx;
    cluster.y += dy;
    for (const i of cluster.ids) [x[i], y[i]] = [x[i] + dx, y[i] + dy];
  };
  const wide = Math.sqrt(Math.min(2, Math.max(0.4, aspect)));

  // Packs `items` with `gap` between their circles. The anchored ones stay; the rest go largest first, each walked
  // out along a spiral, from the notes it links to, to the first free spot. The step grows with the cluster, so two
  // hundred folders stay cheap. A cluster that gained notes may then have grown into a neighbour: the one that grew
  // gives way, else both do.
  const pack = (items: Cluster[], gap: number, stretch: number) => {
    const meets = (a: Point & { r: number }, b: Point & { r: number }) => distance(a, b) < a.r + b.r + gap;
    const placed = items.filter((cluster) => cluster.anchored);
    const known = new Set(placed.flatMap((cluster) => cluster.ids));
    const toPack = items.filter((cluster) => !cluster.anchored).sort((a, b) => b.r - a.r);
    let reached = 0;
    for (const cluster of toPack) {
      const inside = new Set(cluster.ids);
      const linked = cluster.ids.flatMap((i) => near[i].filter((j) => known.has(j) && !inside.has(j)));
      const start = linked.length ? mean(place(linked)) : { x: 0, y: 0 };
      const step = Math.max(20, cluster.r / 2);
      // Folders linked to nothing start where the last one left off, less a few steps, so the walk does not retrace the full ring.
      let k = linked.length ? 1 : Math.max(1, Math.floor(((reached - 3 * step) / step) ** 2));
      let spot = k === 1 ? start : spiral(start, step, k, stretch);
      while (placed.some((other) => meets({ ...spot, r: cluster.r }, other))) spot = spiral(start, step, ++k, stretch);
      if (!linked.length) reached = Math.hypot(spot.x, spot.y);
      move(cluster, spot.x - cluster.x, spot.y - cluster.y);
      placed.push(cluster);
      for (const i of cluster.ids) known.add(i);
    }
    for (let pass = 0; pass < 20; pass++) {
      let moved = false;
      for (const [ia, a] of placed.entries()) {
        for (const b of placed.slice(ia + 1)) {
          if (!meets(a, b)) continue;
          moved = true;
          const apart = distance(a, b);
          const angle = apart < 0.01 ? unit(String(ia), 4) * Math.PI * 2 : Math.atan2(b.y - a.y, b.x - a.x);
          const push = a.r + b.r + gap - apart;
          const [dx, dy] = [Math.cos(angle) * push, Math.sin(angle) * push];
          const share = a.grew === b.grew ? 0.5 : a.grew ? 1 : 0;
          move(a, -dx * share, -dy * share);
          move(b, dx * (1 - share), dy * (1 - share));
        }
      }
      if (!moved) break;
    }
  };

  // A folder's cluster: its own notes and its subfolders' clusters packed together. A top-level one is footed by
  // its island's own circle, a deeper one by the circle round what it holds.
  const build = (node: Branch, top: boolean): Cluster => {
    const items = [...(node.own.length ? [ownCluster(node.path, node.own, top ? (node.kids.length ? GROUP_PADDING : ISLAND_PADDING) : SUB_PADDING)] : []), ...node.kids.map((kid) => build(kid, false))];
    if (items.length > 1) pack(items, SUB_GAP, 1);
    if (items.length === 1 && !top) return items[0];
    const ids = items.flatMap((item) => item.ids);
    const anchored = items.some((item) => item.anchored);
    const grew = items.some((item) => item.grew);
    if (top) {
      const island = islandOf(place(ids), node.kids.length ? GROUP_PADDING : ISLAND_PADDING);
      return { ids, x: island.cx, y: island.cy, r: Math.max(island.rx, island.ry), anchored, grew };
    }
    const [x0, x1] = [Math.min(...items.map((item) => item.x - item.r)), Math.max(...items.map((item) => item.x + item.r))];
    const [y0, y1] = [Math.min(...items.map((item) => item.y - item.r)), Math.max(...items.map((item) => item.y + item.r))];
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    return { ids, x: cx, y: cy, r: Math.max(...items.map((item) => distance(item, { x: cx, y: cy }) + item.r)) + 8, anchored, grew };
  };
  const tops = [...branches.values()].filter((b) => !b.path.includes("/") && b.path === topOf(b.path)).sort((a, b) => (a.path < b.path ? -1 : 1));
  const clusters = tops.map((root) => build(root, true));
  pack(clusters, ISLAND_GAP, wide);

  // A pending link starts beside the notes that link it, spreads from the other pending links and leaves each folder's
  // own cluster. It may sit inside a top-level island: pushed out of a whole island it would end at its far rim, its
  // dashed lines crossing the map.
  const pending = nodes.flatMap((node, i) => (node.folder === null && !fixed[i] ? [i] : []));
  for (const i of pending) {
    const around = near[i].filter((j) => nodes[j].folder !== null);
    const base = around.length ? mean(place(around)) : { x: 0, y: 0 };
    x[i] = base.x + (unit(nodes[i].id, 1) - 0.5) * LINK_LENGTH;
    y[i] = base.y + (unit(nodes[i].id, 2) - 0.5) * LINK_LENGTH;
  }
  const grounds = owned.map(({ ids, padding }) => islandOf(place(ids), padding));
  for (let pass = 0; pass < 20; pass++) {
    let moved = false;
    for (const i of pending) {
      for (const g of grounds) {
        let [vx, vy] = [x[i] - g.cx, y[i] - g.cy];
        let reach = Math.hypot(vx / g.rx, vy / g.ry);
        if (reach >= 1) continue;
        moved = true;
        if (reach < 0.001) {
          const angle = unit(nodes[i].id, 3) * Math.PI * 2;
          [vx, vy, reach] = [Math.cos(angle) * g.rx * 0.5, Math.sin(angle) * g.ry * 0.5, 0.5];
        }
        [x[i], y[i]] = [g.cx + (vx * 1.08) / reach, g.cy + (vy * 1.08) / reach];
      }
      for (const j of pending) {
        if (j >= i) break;
        const d = distance({ x: x[i], y: y[i] }, { x: x[j], y: y[j] });
        if (d >= PENDING_SPACE) continue;
        moved = true;
        const angle = d < 0.01 ? unit(nodes[i].id, 5) * Math.PI * 2 : Math.atan2(y[i] - y[j], x[i] - x[j]);
        const push = (PENDING_SPACE - d) / 2 + 1;
        [x[i], y[i]] = [x[i] + Math.cos(angle) * push, y[i] + Math.sin(angle) * push];
        [x[j], y[j]] = [x[j] - Math.cos(angle) * push, y[j] - Math.sin(angle) * push];
      }
    }
    if (!moved) break;
  }

  // No point lies over another, a saved one included (a drop can land on a neighbour): a pair that touches is pushed
  // apart along the line between them, a placed point giving way before a saved one.
  const radius = nodes.map((_, i) => pointRadius(near[i].length));
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const reach = radius[i] + radius[j] + POINT_GAP;
        let [vx, vy] = [x[j] - x[i], y[j] - y[i]];
        let d = Math.hypot(vx, vy);
        if (d >= reach) continue;
        moved = true;
        if (d < 0.01) {
          const angle = unit(nodes[j].id, 6) * Math.PI * 2;
          [vx, vy, d] = [Math.cos(angle), Math.sin(angle), 1];
        }
        const gap = reach - d;
        const share = fixed[i] === fixed[j] ? 0.5 : fixed[i] ? 1 : 0;
        x[i] -= (vx / d) * gap * (1 - share);
        y[i] -= (vy / d) * gap * (1 - share);
        x[j] += (vx / d) * gap * share;
        y[j] += (vy / d) * gap * share;
      }
    }
    if (!moved) break;
  }

  return Object.fromEntries(nodes.map((node, i) => [node.id, { x: x[i], y: y[i] }]));
}

/** A point's radius in layout units for a note with `degree` connections, as the map draws it. */
// Grows with the square root of the links and stops at 22, so a hub that links to everything does not swallow its island.
export const pointRadius = (degree: number) => Math.min(6 + 3 * Math.sqrt(degree), 22);


/** An ellipse around each top-level folder's points, those of its subfolders included, every one of them inside it (RC-92). */
export function islands(nodes: { id: string; folder: string | null }[], positions: Positions, padding?: number): Island[] {
  const byFolder = new Map<string, Point[]>();
  for (const node of nodes) {
    const at = positions[node.id];
    if (node.folder !== null && at) append(byFolder, topOf(node.folder), at);
  }
  const grouped = new Set(nodes.flatMap((node) => (node.folder?.includes("/") ? [topOf(node.folder)] : [])));
  return [...byFolder].map(([folder, points]) => ({ folder, ...islandOf(points, padding ?? (grouped.has(folder) ? GROUP_PADDING : ISLAND_PADDING)) }));
}

/** A folder's island: `depth` 0 for a top-level folder, 1 for its subfolder, and so on. */
export type Blob = { folder: string; depth: number; count: number; outlines: Point[][] };

// A spot's pull on the field: 1 at its centre, 0 at `BLOB_RADIUS`. The island is where the summed pull passes `BLOB_LEVEL`.
export const BLOB_RADIUS = 74;
const BLOB_LEVEL = 0.5;
const GROUP_BLOB_RADIUS = GROUP_PADDING - 1;

// Marching squares: which two sides of a cell (top, right, bottom, left) the contour joins, by the corners inside.
const SIDES = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]], [[3, 2]], [[0, 2]], [[0, 1], [3, 2]], [[1, 2]], [[3, 1]], [[0, 1]], [[3, 0]], []] as number[][][];

/** Closed curves round the places where the spots' summed pull is over the level, smoothed. */
function contours(spots: Point[], radius: number): Point[][] {
  const g = radius / 6;
  const x0 = Math.min(...spots.map((p) => p.x)) - radius - 2 * g;
  const y0 = Math.min(...spots.map((p) => p.y)) - radius - 2 * g;
  const cols = Math.ceil((Math.max(...spots.map((p) => p.x)) + radius + 2 * g - x0) / g) + 1;
  const rows = Math.ceil((Math.max(...spots.map((p) => p.y)) + radius + 2 * g - y0) / g) + 1;
  const field = new Float32Array(cols * rows);
  for (const s of spots) {
    for (let j = Math.max(0, Math.floor((s.y - radius - y0) / g)); j <= Math.min(rows - 1, Math.ceil((s.y + radius - y0) / g)); j++) {
      for (let i = Math.max(0, Math.floor((s.x - radius - x0) / g)); i <= Math.min(cols - 1, Math.ceil((s.x + radius - x0) / g)); i++) {
        const d = ((x0 + i * g - s.x) ** 2 + (y0 + j * g - s.y) ** 2) / radius ** 2;
        if (d < 1) field[j * cols + i] += (1 - d) ** 2;
      }
    }
  }
  // A side is named by its first corner and direction: 2 * cell + 0 runs right, + 1 runs down.
  const link = new Map<number, number[]>();
  const join = (a: number, b: number) => {
    link.set(a, [...(link.get(a) ?? []), b]);
    link.set(b, [...(link.get(b) ?? []), a]);
  };
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const c = j * cols + i;
      const mask = Number(field[c] > BLOB_LEVEL) + 2 * Number(field[c + 1] > BLOB_LEVEL) + 4 * Number(field[c + cols + 1] > BLOB_LEVEL) + 8 * Number(field[c + cols] > BLOB_LEVEL);
      const sides = [2 * c, 2 * (c + 1) + 1, 2 * (c + cols), 2 * c + 1];
      for (const [a, b] of SIDES[mask]) join(sides[a], sides[b]);
    }
  }
  const where = (side: number): Point => {
    const [c, down] = [Math.floor(side / 2), side % 2];
    const [a, b] = [field[c], field[c + (down ? cols : 1)]];
    const t = (BLOB_LEVEL - a) / (b - a);
    const [i, j] = [c % cols, Math.floor(c / cols)];
    return { x: x0 + (i + (down ? 0 : t)) * g, y: y0 + (j + (down ? t : 0)) * g };
  };
  const seen = new Set<number>();
  const loops: Point[][] = [];
  for (const start of link.keys()) {
    if (seen.has(start)) continue;
    const loop: Point[] = [];
    let [before, here] = [-1, start];
    while (!seen.has(here)) {
      seen.add(here);
      loop.push(where(here));
      const next = link.get(here)!.find((n) => n !== before && !seen.has(n));
      if (next === undefined) break;
      [before, here] = [here, next];
    }
    // A loop with no room for a title is a pinhole in the field, not a shape.
    const area = Math.abs(loop.reduce((sum, p, i) => sum + p.x * loop[(i + 1) % loop.length].y - loop[(i + 1) % loop.length].x * p.y, 0)) / 2;
    if (loop.length > 3 && area > radius * radius * 0.5) loops.push(loop);
  }
  // Two rounds of corner cutting take the last angles out of the grid's steps.
  return loops.map((loop) => {
    let curve = loop;
    for (let pass = 0; pass < 2; pass++) curve = curve.flatMap((p, i) => {
      const q = curve[(i + 1) % curve.length];
      return [{ x: 0.75 * p.x + 0.25 * q.x, y: 0.75 * p.y + 0.25 * q.y }, { x: 0.25 * p.x + 0.75 * q.x, y: 0.25 * p.y + 0.75 * q.y }];
    });
    return curve;
  });
}

// A gap wider than this is not bridged: a point left far from its folder (dropped there) gets a blob of its own
// instead of a long arm across the map.
const BRIDGE_REACH = 4 * BLOB_RADIUS;

/** Spots along the shortest links that join a folder's points into one piece, so a folder is one island. */
function bridges(points: Point[]): Point[] {
  // Past this many points the folder is dense enough to hold together, and the search would cost a frame.
  if (points.length < 2 || points.length > 300) return [];
  const spots: Point[] = [];
  const reached = new Set([0]);
  const nearest = points.map((p) => ({ d: distance(p, points[0]), from: 0 }));
  while (reached.size < points.length) {
    let next = -1;
    nearest.forEach((n, i) => {
      if (!reached.has(i) && (next < 0 || n.d < nearest[next].d)) next = i;
    });
    const [a, b] = [points[nearest[next].from], points[next]];
    if (nearest[next].d <= BRIDGE_REACH) for (let t = BLOB_RADIUS / 2; t < nearest[next].d; t += BLOB_RADIUS / 2) spots.push({ x: a.x + ((b.x - a.x) * t) / nearest[next].d, y: a.y + ((b.y - a.y) * t) / nearest[next].d });
    reached.add(next);
    points.forEach((p, i) => {
      const d = distance(p, points[next]);
      if (d < nearest[i].d) nearest[i] = { d, from: next };
    });
  }
  return spots;
}

/**
 * A folder's island as a soft blob round the points of every note in it, subfolders included, and whatever `extra`
 * puts beside them (titles, its name); with no `extra`, room for a title to the right of each point. A subfolder gets
 * a blob of its own, `depth` levels down, drawn inside its parent's. A top-level blob lies inside `islands()`' ellipse (RC-92). Parents come before children.
 */
export function blobs(nodes: { id: string; folder: string | null }[], positions: Positions, extra?: Map<string, Point[]>, maxDepth = Infinity): Blob[] {
  const byFolder = new Map<string, { count: number; spots: Point[] }>();
  const ancestors = (folder: string) => folder.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/")).filter((_, i) => i <= maxDepth);
  for (const node of nodes) {
    const at = positions[node.id];
    if (node.folder === null || !at) continue;
    const spots = [at];
    if (!extra) for (let reach = 30; reach <= LABEL_REACH; reach += 30) spots.push({ x: at.x + reach, y: at.y });
    for (const path of ancestors(node.folder)) {
      const group = byFolder.get(path) ?? { count: 0, spots: [] };
      byFolder.set(path, group);
      group.count++;
      group.spots.push(...spots);
    }
  }
  const hasKids = new Set([...byFolder.keys()].flatMap((path) => (path.includes("/") ? [path.slice(0, path.lastIndexOf("/"))] : [])));
  const made: Blob[] = [];
  for (const [folder, { count, spots }] of [...byFolder].sort((a, b) => a[0].split("/").length - b[0].split("/").length)) {
    made.push({ folder, depth: folder.split("/").length - 1, count, outlines: contours([...spots, ...bridges(spots), ...(extra?.get(folder) ?? [])], hasKids.has(folder) && !folder.includes("/") ? GROUP_BLOB_RADIUS : BLOB_RADIUS) });
  }
  return made;
}
