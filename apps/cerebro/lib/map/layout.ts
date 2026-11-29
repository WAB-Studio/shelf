import { z } from "zod";

// RC-34: a force layout written here, no library. Pure and seeded, so a run repeats.
export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

export const pointSchema = z.object({ x: z.number(), y: z.number() });
// A place saved by the current algorithm carries its version; one saved before has none and is laid out again.
export const LAYOUT_VERSION = 2;
export const savedPointSchema = pointSchema.extend({ v: z.literal(LAYOUT_VERSION) });
// The saved layout: note id to its place. One schema for the browser and the server action.
export const positionsSchema = z.record(z.uuid(), pointSchema).refine((positions) => Object.keys(positions).length <= 2500);

export type LayoutInput = {
  nodes: { id: string; folder: string | null }[];
  edges: { from: string; to: string }[];
  /** Places kept as they are; the layout moves only the notes missing from it. */
  saved?: Positions;
  seed?: number;
  iterations?: number;
};

export type Island = { folder: string; cx: number; cy: number; rx: number; ry: number };

const LINK_LENGTH = 70;
const PUSH_RADIUS = 100;
const CELL = 100003;
const PULL = 0.15;
const ISLAND_PADDING = 70;
const ISLAND_GAP = 36;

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

const mean = (points: Point[]): Point => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });

function append<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** The smallest axis-aligned ellipse about the box centre that holds every point, grown by `padding`. */
function fit(points: Point[], padding: number) {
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
            const push = ((PUSH_RADIUS - d) / PUSH_RADIUS) * 14 * alpha;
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

/**
 * Each folder is laid out as a compact cluster of its own (links inside the folder pull, a strong pull holds it
 * to its centre), then the clusters are packed so no two islands touch (RC-33). A pending link sits beside the
 * notes that link it, outside every island.
 */
export function layout({ nodes, edges, saved = {}, seed = 1, iterations = 150 }: LayoutInput): Positions {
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

  // Every folder's footprint is a circle holding its island, so circles that do not meet mean islands that do not meet.
  const circles: { x: number; y: number; r: number }[] = [];
  const fresh: { ids: number[]; at: Point; r: number }[] = [];
  for (const folder of [...members.keys()].sort()) {
    const ids = members.get(folder)!;
    const anchored = ids.filter((i) => fixed[i]);
    const spread = 30 * Math.sqrt(ids.length) + 20;
    const centre = anchored.length ? mean(place(anchored)) : { x: 0, y: 0 };
    for (const i of ids) {
      if (fixed[i]) continue;
      const around = near[i].filter((j) => fixed[j] && nodes[j].folder === folder);
      const base = around.length ? mean(place(around)) : centre;
      const jitter = around.length ? LINK_LENGTH : spread;
      x[i] = base.x + (random() - 0.5) * jitter;
      y[i] = base.y + (random() - 0.5) * jitter;
    }
    if (anchored.length < ids.length) relax(x, y, ids, fixed, inFolder.get(folder) ?? [], centre, random, iterations);
    const island = fit(place(ids), ISLAND_PADDING);
    const r = Math.max(island.rx, island.ry);
    if (anchored.length) circles.push({ x: island.cx, y: island.cy, r });
    else fresh.push({ ids, at: { x: island.cx, y: island.cy }, r });
  }

  // Largest first, each walked out along a spiral from the middle to the first free spot.
  fresh.sort((a, b) => b.r - a.r);
  for (const cluster of fresh) {
    let spot = { x: 0, y: 0 };
    for (let k = 1; circles.some((c) => Math.hypot(c.x - spot.x, c.y - spot.y) < c.r + cluster.r + ISLAND_GAP); k++) {
      spot = { x: 20 * Math.sqrt(k) * Math.cos(k * 2.39996), y: 20 * Math.sqrt(k) * Math.sin(k * 2.39996) };
    }
    circles.push({ ...spot, r: cluster.r });
    for (const i of cluster.ids) {
      x[i] += spot.x - cluster.at.x;
      y[i] += spot.y - cluster.at.y;
    }
  }

  // A pending link starts beside the notes that link it, then leaves any island it fell into.
  const grounds = [...members.values()].map((ids) => fit(place(ids), ISLAND_PADDING));
  nodes.forEach((node, i) => {
    if (node.folder !== null || fixed[i]) return;
    const around = near[i].filter((j) => nodes[j].folder !== null);
    const base = around.length ? mean(place(around)) : { x: 0, y: 0 };
    x[i] = base.x + (random() - 0.5) * LINK_LENGTH;
    y[i] = base.y + (random() - 0.5) * LINK_LENGTH;
    for (let pass = 0; pass < 3; pass++) {
      for (const g of grounds) {
        const [vx, vy] = [x[i] - g.cx, y[i] - g.cy];
        const reach = Math.hypot(vx / g.rx, vy / g.ry);
        if (reach >= 1) continue;
        const out = 1.08 / Math.max(reach, 0.001);
        x[i] = g.cx + vx * out;
        y[i] = g.cy + vy * out;
      }
    }
  });

  return Object.fromEntries(nodes.map((node, i) => [node.id, { x: x[i], y: y[i] }]));
}

/** An ellipse around each folder's points, every one of them inside it (RC-33). */
export function islands(nodes: { id: string; folder: string | null }[], positions: Positions, padding = ISLAND_PADDING): Island[] {
  const byFolder = new Map<string, Point[]>();
  for (const node of nodes) {
    const at = positions[node.id];
    if (node.folder !== null && at) append(byFolder, node.folder, at);
  }
  return [...byFolder].map(([folder, points]) => ({ folder, ...fit(points, padding) }));
}
