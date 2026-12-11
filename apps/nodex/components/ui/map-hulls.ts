import type { Core } from "cytoscape";

import { folderColour } from "./theme";

// RC-101: each folder's outline, a soft blob round its notes, their titles and its subfolders' outlines. Cytoscape's
// compound nodes only hold the room; the blobs are drawn here, under the points, from the members' places.

type P = { x: number; y: number };
export type Hull = { id: string; folder: string; label: string; depth: number; points: P[] };

// How far a blob reaches past its notes, and past a subfolder's blob (room for the subfolder's name too).
const PAD = 20;
const NEST = 26;

const ring = (x: number, y: number, r: number, n = 10): P[] => Array.from({ length: n }, (_, i) => ({ x: x + r * Math.cos((2 * Math.PI * i) / n), y: y + r * Math.sin((2 * Math.PI * i) / n) }));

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

/** Every folder's blob in map units, parents first. */
export function hullsOf(cy: Core): Hull[] {
  const byId = new Map<string, P[]>();
  const hulls: Hull[] = [];
  cy.nodes(".folder")
    .sort((a, b) => b.data("depth") - a.data("depth"))
    .forEach((folder) => {
      const samples: P[] = [];
      folder.children(".note").forEach((note) => {
        const { x, y } = note.position();
        const label = note.boundingBox({ includeLabels: true, includeOverlays: false, includeUnderlays: false });
        samples.push(...ring(x, y, note.width() / 2 + PAD), ...ring(label.x2, y, PAD, 6));
      });
      folder.children(".folder").forEach((child) => {
        for (const p of byId.get(child.id()) ?? []) samples.push(...ring(p.x, p.y, NEST, 6));
      });
      if (samples.length === 0) return;
      const points = convex(samples);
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
    // Chaikin's corner cutting, three rounds: the hull's corners melt into a soft curve that never leaves it.
    let points = hull.points;
    for (let round = 0; round < 3; round++)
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
