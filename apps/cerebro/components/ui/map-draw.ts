import type { MapEdge, MapNode } from "@/lib/map/graph";
import { islands, type Positions } from "@/lib/map/layout";
import { folderColour } from "./theme";

// The canvas drawing of the map (docs/cerebro/DESIGN.md «Mapa»): sizes, glow and colours live here and nowhere else.
export type View = { x: number; y: number; k: number };

export type Scene = {
  nodes: MapNode[];
  edges: MapEdge[];
  positions: Positions;
  selectedId: string | null;
  groups: boolean;
  view: View;
  width: number;
  height: number;
  compact: boolean;
  fonts: { sans: string; display: string };
  rootName: string;
};

const PENDING = "#FBBF24";
const PENDING_TEXT = "#FCD34D";
const LINE = "#3A4A60";
const ACCENT = "#5EEAD4";
const INK = "#E6E9EF";

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

export const colourOf = (node: MapNode) => (node.folder === null ? PENDING : folderColour(node.folder));

/** A point's diameter: 12 plus 5 per connection (4 and 10 on the phone). */
export const radiusOf = (node: MapNode, compact: boolean) => (compact ? 10 + 4 * node.degree : 12 + 5 * node.degree) / 2;

/** The view that shows every point with a margin. */
export function fitView(positions: Positions, ids: string[], width: number, height: number, margin = 120): View {
  const points = ids.flatMap((id) => (positions[id] ? [positions[id]] : []));
  if (points.length === 0 || width === 0) return { x: width / 2, y: height / 2, k: 1 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(2, Math.max(0.1, Math.min((width - margin * 2) / Math.max(x1 - x0, 1), (height - margin * 2) / Math.max(y1 - y0, 1))));
  return { k, x: width / 2 - ((x0 + x1) / 2) * k, y: height / 2 - ((y0 + y1) / 2) * k };
}

/** The id of the point under a screen position, or null. */
export function hitTest(scene: Scene, sx: number, sy: number): string | null {
  const { view, positions } = scene;
  for (let i = scene.nodes.length - 1; i >= 0; i--) {
    const node = scene.nodes[i];
    const at = positions[node.id];
    if (!at) continue;
    const reach = Math.max(radiusOf(node, scene.compact) * view.k, 10) + 4;
    if (Math.hypot(at.x * view.k + view.x - sx, at.y * view.k + view.y - sy) <= reach) return node.id;
  }
  return null;
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, positions, selectedId } = scene;
  const sx = (x: number) => x * view.k + view.x;
  const sy = (y: number) => y * view.k + view.y;
  ctx.clearRect(0, 0, scene.width, scene.height);

  if (scene.groups) {
    for (const island of islands(scene.nodes, positions)) {
      const colour = folderColour(island.folder);
      const [cx, cy, rx, ry] = [sx(island.cx), sy(island.cy), island.rx * view.k, island.ry * view.k];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      fill.addColorStop(0, rgba(colour, 0.13));
      fill.addColorStop(0.7, rgba(colour, 0.05));
      fill.addColorStop(1, rgba(colour, 0));
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(colour, 0.35);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 ${scene.compact ? 10 : 12}px ${scene.fonts.display}`;
      ctx.letterSpacing = "1.7px";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = colour;
      ctx.fillText((island.folder === "" ? scene.rootName : island.folder).toUpperCase(), cx, cy - ry + (scene.compact ? 8 : 16));
      ctx.letterSpacing = "0px";
    }
  }

  const near = new Set(selectedId ? [selectedId, ...(scene.nodes.find((node) => node.id === selectedId)?.neighbours ?? [])] : []);
  for (const edge of scene.edges) {
    const a = positions[edge.from];
    const b = positions[edge.to];
    if (!a || !b) continue;
    const hot = edge.from === selectedId || edge.to === selectedId;
    ctx.beginPath();
    ctx.moveTo(sx(a.x), sy(a.y));
    ctx.lineTo(sx(b.x), sy(b.y));
    ctx.setLineDash(edge.pending ? [5, 4] : []);
    ctx.lineWidth = hot ? 2 : 1;
    ctx.strokeStyle = edge.pending ? PENDING : hot ? ACCENT : LINE;
    ctx.globalAlpha = hot ? 0.95 : 0.8;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const node of scene.nodes) {
    const at = positions[node.id];
    if (!at) continue;
    const selected = node.id === selectedId;
    const colour = colourOf(node);
    const x = sx(at.x);
    const y = sy(at.y);
    const r = Math.max(radiusOf(node, scene.compact) * view.k, 3);
    ctx.globalAlpha = selectedId === null || near.has(node.id) ? 1 : 0.5;
    if (node.folder === null) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = PENDING;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      if (selected) {
        ctx.beginPath();
        ctx.arc(x, y, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,.14)";
        ctx.fill();
      }
      ctx.shadowColor = colour;
      ctx.shadowBlur = selected ? 34 : 18;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    if (view.k >= 0.5 || near.has(node.id)) {
      ctx.font = `${node.folder === null ? "italic " : ""}${selected ? 600 : 500} ${(selected ? 15 : scene.compact ? 12 : 13)}px ${scene.fonts.sans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = node.folder === null ? PENDING_TEXT : INK;
      ctx.fillText(node.title, x, y + r + 8);
    }
  }
  ctx.globalAlpha = 1;
}
