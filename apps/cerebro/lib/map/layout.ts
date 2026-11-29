import { z } from "zod";

// RC-34: a force layout written here, no library. Pure and seeded, so a run repeats.
export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

export const pointSchema = z.object({ x: z.number(), y: z.number() });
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

export function layout({ nodes, edges, saved = {}, seed = 1, iterations = 150 }: LayoutInput): Positions {
  const random = mulberry32(seed);
  const count = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const spread = 60 * Math.sqrt(count) + 80;
  const folders = [...new Set(nodes.flatMap((node) => (node.folder === null ? [] : [node.folder])))].sort();
  const anchor = new Map<string, Point>(
    folders.map((folder, i) => {
      const radius = folders.length > 1 ? 0.8 * spread * Math.sqrt((i + 0.5) / folders.length) : 0;
      return [folder, { x: radius * Math.cos(i * 2.39996), y: radius * Math.sin(i * 2.39996) }];
    }),
  );
  const near: number[][] = nodes.map(() => []);
  const links: [number, number][] = [];
  for (const edge of edges) {
    const a = index.get(edge.from);
    const b = index.get(edge.to);
    if (a === undefined || b === undefined) continue;
    near[a].push(b);
    near[b].push(a);
    links.push([a, b]);
  }

  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const fixed = nodes.map((node) => saved[node.id] !== undefined);
  const placed = [...fixed];
  nodes.forEach((node, i) => {
    const kept = saved[node.id];
    if (kept) {
      x[i] = kept.x;
      y[i] = kept.y;
      return;
    }
    const around = near[i].filter((j) => placed[j]);
    const base = around.length
      ? { x: around.reduce((sum, j) => sum + x[j], 0) / around.length, y: around.reduce((sum, j) => sum + y[j], 0) / around.length }
      : ((node.folder === null ? undefined : anchor.get(node.folder)) ?? { x: 0, y: 0 });
    const jitter = around.length ? LINK_LENGTH : spread * 0.3;
    x[i] = base.x + (random() - 0.5) * jitter;
    y[i] = base.y + (random() - 0.5) * jitter;
    placed[i] = true;
  });

  if (fixed.some((isFixed) => !isFixed)) {
    const dx = new Float64Array(count);
    const dy = new Float64Array(count);
    for (let step = 0; step < iterations; step++) {
      const alpha = Math.max(0.02, 1 - step / iterations);
      dx.fill(0);
      dy.fill(0);

      // Points push only their neighbours within `PUSH_RADIUS`, found through a grid so 2 000 points stay cheap.
      const cells = new Map<number, number[]>();
      for (let i = 0; i < count; i++) {
        const key = Math.floor(x[i] / PUSH_RADIUS) * CELL + Math.floor(y[i] / PUSH_RADIUS);
        const cell = cells.get(key);
        if (cell) cell.push(i);
        else cells.set(key, [i]);
      }
      for (let i = 0; i < count; i++) {
        const cx = Math.floor(x[i] / PUSH_RADIUS);
        const cy = Math.floor(y[i] / PUSH_RADIUS);
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gy = cy - 1; gy <= cy + 1; gy++) {
            for (const j of cells.get(gx * CELL + gy) ?? []) {
              if (j === i) continue;
              let vx = x[i] - x[j];
              let vy = y[i] - y[j];
              let d = Math.hypot(vx, vy);
              if (d >= PUSH_RADIUS) continue;
              if (d < 0.01) {
                vx = random() - 0.5;
                vy = random() - 0.5;
                d = Math.hypot(vx, vy) || 1;
              }
              const push = ((PUSH_RADIUS - d) / PUSH_RADIUS) * 14 * alpha;
              dx[i] += (vx / d) * push;
              dy[i] += (vy / d) * push;
            }
          }
        }
      }

      for (const [a, b] of links) {
        const vx = x[b] - x[a];
        const vy = y[b] - y[a];
        const d = Math.hypot(vx, vy) || 1;
        const pull = (d - LINK_LENGTH) * 0.1 * alpha;
        dx[a] += (vx / d) * pull;
        dy[a] += (vy / d) * pull;
        dx[b] -= (vx / d) * pull;
        dy[b] -= (vy / d) * pull;
      }

      const centres = new Map<string, { x: number; y: number; n: number }>();
      nodes.forEach((node, i) => {
        if (node.folder === null) return;
        const total = centres.get(node.folder) ?? { x: 0, y: 0, n: 0 };
        total.x += x[i];
        total.y += y[i];
        total.n++;
        centres.set(node.folder, total);
      });
      nodes.forEach((node, i) => {
        const centre = node.folder === null ? undefined : centres.get(node.folder);
        if (!centre) return;
        dx[i] += (centre.x / centre.n - x[i]) * 0.04 * alpha;
        dy[i] += (centre.y / centre.n - y[i]) * 0.04 * alpha;
      });

      const cap = 30 * alpha + 1;
      for (let i = 0; i < count; i++) {
        if (fixed[i]) continue;
        const d = Math.hypot(dx[i], dy[i]);
        const scale = d > cap ? cap / d : 1;
        x[i] += dx[i] * scale;
        y[i] += dy[i] * scale;
      }
    }
  }

  return Object.fromEntries(nodes.map((node, i) => [node.id, { x: x[i], y: y[i] }]));
}

/** An ellipse around each folder's points; every corner of their box lies inside it (RC-33). */
export function islands(nodes: { id: string; folder: string | null }[], positions: Positions, padding = 70): Island[] {
  const boxes = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  for (const node of nodes) {
    const at = positions[node.id];
    if (node.folder === null || !at) continue;
    const box = boxes.get(node.folder);
    if (!box) boxes.set(node.folder, { x0: at.x, y0: at.y, x1: at.x, y1: at.y });
    else {
      box.x0 = Math.min(box.x0, at.x);
      box.y0 = Math.min(box.y0, at.y);
      box.x1 = Math.max(box.x1, at.x);
      box.y1 = Math.max(box.y1, at.y);
    }
  }
  return [...boxes].map(([folder, box]) => ({
    folder,
    cx: (box.x0 + box.x1) / 2,
    cy: (box.y0 + box.y1) / 2,
    rx: ((box.x1 - box.x0) / 2) * Math.SQRT2 + padding,
    ry: ((box.y1 - box.y0) / 2) * Math.SQRT2 + padding,
  }));
}
