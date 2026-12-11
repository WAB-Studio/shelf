import type { Core } from "cytoscape";

import { folderColour } from "./theme";

// RC-101: each folder's outline, a soft blob round its notes, their titles and its subfolders' outlines. Cytoscape's
// compound nodes only hold the room; the blobs are drawn here, under the points, from the members' places.

type P = { x: number; y: number };
export type Hull = { id: string; folder: string; label: string; depth: number; points: P[] };

// How far a blob reaches past its notes, and past a subfolder's blob (room for the subfolder's name too).
const PAD = 18;
const NEST = 16;

type Circle = P & { r: number };

// Andrew's monotone chain.
function convex(points: P[]): P[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: P[]) => {
    const out: P[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

// How far along the ray from `o` at angle `a` the last of `circles` ends (0 when the ray misses them all).
function reach(o: P, a: number, circles: Circle[]) {
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  let far = 0;
  for (const c of circles) {
    const [dx, dy] = [c.x - o.x, c.y - o.y];
    const along = dx * ux + dy * uy;
    const off = dx * dx + dy * dy - along * along;
    if (off <= c.r * c.r) far = Math.max(far, along + Math.sqrt(c.r * c.r - off));
  }
  return far;
}

// How far along the same ray the convex polygon `hull` (round `o`) ends.
function edge(o: P, a: number, hull: P[]) {
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  let far = 0;
  hull.forEach((p, i) => {
    const q = hull[(i + 1) % hull.length];
    const [ex, ey] = [q.x - p.x, q.y - p.y];
    const det = ux * -ey - uy * -ex;
    if (Math.abs(det) < 1e-9) return;
    const [wx, wy] = [p.x - o.x, p.y - o.y];
    const t = (wx * -ey - wy * -ex) / det;
    const s = (ux * wy - uy * wx) / det;
    if (s >= 0 && s <= 1) far = Math.max(far, t);
  });
  return far;
}

/**
 * A soft blob round `circles`: traced along rays from their centre to the last circle each ray crosses, never deeper in
 * than half way to their hull (so a gap between members never pinches the blob), then rounded with the rays
 * beside it, so it swells and dips gently instead of running in straight sides.
 */
function blob(circles: Circle[]): P[] {
  const o = { x: circles.reduce((sum, c) => sum + c.x, 0) / circles.length, y: circles.reduce((sum, c) => sum + c.y, 0) / circles.length };
  const hull = convex(circles.flatMap((c) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: c.x + c.r * Math.cos((k * Math.PI) / 4), y: c.y + c.r * Math.sin((k * Math.PI) / 4) }))));
  // Rays close enough that none slips past a circle at the far edge.
  const far = Math.max(...circles.map((c) => Math.hypot(c.x - o.x, c.y - o.y) + c.r));
  const RAYS = Math.min(720, Math.max(96, Math.ceil((2 * Math.PI * far) / (PAD * 0.6))));
  const angles = Array.from({ length: RAYS }, (_, i) => (2 * Math.PI * i) / RAYS);
  const raw = angles.map((a) => Math.max(reach(o, a, circles), 0.5 * edge(o, a, hull)));
  // Widen every reach over its neighbours, then average twice over half that width: a lone far ray becomes a round lobe,
  // never a spike or a notch, and no ray ends short of where it reached.
  const span = Math.max(2, Math.round(RAYS / 72));
  const around = (list: number[], i: number, width: number) => Array.from({ length: 2 * width + 1 }, (_, k) => list[(i + k - width + RAYS) % RAYS]);
  const average = (list: number[]) => list.map((_, i) => around(list, i, span).reduce((sum, r) => sum + r, 0) / (2 * span + 1));
  const radii = average(average(raw.map((_, i) => Math.max(...around(raw, i, 2 * span)))));
  return angles.map((a, i) => ({ x: o.x + radii[i] * Math.cos(a), y: o.y + radii[i] * Math.sin(a) }));
}

/** Every folder's blob in map units, parents first. */
export function hullsOf(cy: Core): Hull[] {
  const byId = new Map<string, P[]>();
  const hulls: Hull[] = [];
  cy.nodes(".folder")
    .sort((a, b) => b.data("depth") - a.data("depth"))
    .forEach((folder) => {
      const circles: Circle[] = [];
      folder.children(".note").forEach((note) => {
        const { x, y } = note.position();
        const end = note.boundingBox({ includeLabels: true, includeOverlays: false, includeUnderlays: false }).x2;
        // The point, and its title as a row of circles out to its end.
        circles.push({ x, y, r: note.width() / 2 + PAD });
        for (let at = x + PAD; at < end; at += PAD) circles.push({ x: at, y, r: PAD });
        circles.push({ x: end, y, r: PAD });
      });
      folder.children(".folder").forEach((child) => {
        for (const p of byId.get(child.id()) ?? []) circles.push({ ...p, r: NEST });
      });
      if (circles.length === 0) return;
      const points = blob(circles);
      byId.set(folder.id(), points);
      hulls.push({ id: folder.id(), folder: folder.data("folder"), label: folder.data("label"), depth: folder.data("depth"), points });
    });
  return hulls.reverse();
}

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

/** Draws the blobs on `canvas`, under Cytoscape's. */
export function drawHulls(cy: Core, canvas: HTMLCanvasElement, hulls: Hull[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width } = canvas.getBoundingClientRect();
  const ratio = canvas.width / Math.max(width, 1);
  const [zoom, pan] = [cy.zoom(), cy.pan()];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(ratio * zoom, 0, 0, ratio * zoom, ratio * pan.x, ratio * pan.y);
  for (const hull of hulls) {
    // Chaikin's corner cutting, two rounds, rounds off what is left of the rays' steps.
    let points = hull.points;
    for (let round = 0; round < 2; round++)
      points = points.flatMap((p, i) => {
        const q = points[(i + 1) % points.length];
        return [{ x: 0.75 * p.x + 0.25 * q.x, y: 0.75 * p.y + 0.25 * q.y }, { x: 0.25 * p.x + 0.75 * q.x, y: 0.25 * p.y + 0.75 * q.y }];
      });
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    const nested = hull.depth > 0;
    const colour = folderColour(hull.folder);
    ctx.fillStyle = rgba(colour, nested ? 0.07 : 0.1);
    ctx.fill();
    ctx.lineWidth = (nested ? 1 : 1.5) / zoom;
    ctx.strokeStyle = rgba(colour, nested ? 0.38 : 0.5);
    ctx.stroke();
  }
}

/** A blob's box on screen. */
export function screenBox(cy: Core, hull: Hull) {
  const [zoom, pan] = [cy.zoom(), cy.pan()];
  const xs = hull.points.map((p) => p.x * zoom + pan.x);
  const ys = hull.points.map((p) => p.y * zoom + pan.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
