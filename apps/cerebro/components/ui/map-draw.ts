import type { MapEdge, MapNode } from "@/lib/map/graph";
import { type Island, islands, type Positions } from "@/lib/map/layout";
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

/** A point's radius on screen, never under 3 px. */
export const screenRadius = (node: MapNode, scene: Pick<Scene, "view" | "compact">) => Math.max(radiusOf(node, scene.compact) * scene.view.k, 3);

/** The view that shows every point and island with a small margin; a map of one to three notes is not blown up. */
export function fitView(nodes: MapNode[], positions: Positions, width: number, height: number, margin = 40): View {
  const points = nodes.flatMap((node) => (positions[node.id] ? [positions[node.id]] : []));
  if (points.length === 0 || width === 0) return { x: width / 2, y: height / 2, k: 1 };
  const spans = [...points.map(({ x, y }) => [x, x, y, y]), ...islands(nodes, positions).map((i) => [i.cx - i.rx, i.cx + i.rx, i.cy - i.ry, i.cy + i.ry])];
  const [x0, x1, y0, y1] = [Math.min(...spans.map((b) => b[0])), Math.max(...spans.map((b) => b[1])), Math.min(...spans.map((b) => b[2])), Math.max(...spans.map((b) => b[3]))];
  const cap = nodes.length <= 3 ? 1.2 : 2;
  const k = Math.min(cap, Math.max(0.1, Math.min((width - margin * 2) / Math.max(x1 - x0, 1), (height - margin * 2) / Math.max(y1 - y0, 1))));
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

type Box = { x0: number; y0: number; x1: number; y1: number };

// Boxes hashed into 64 px cells, so a label is tested only against the boxes near it.
const CELL = 64;
class Taken {
  private cells = new Map<number, Box[]>();
  private any(box: Box, visit: (cell: Box[]) => boolean) {
    for (let cx = Math.floor(box.x0 / CELL); cx <= Math.floor(box.x1 / CELL); cx++) {
      for (let cy = Math.floor(box.y0 / CELL); cy <= Math.floor(box.y1 / CELL); cy++) {
        const key = cx * 100003 + cy;
        let cell = this.cells.get(key);
        if (!cell) this.cells.set(key, (cell = []));
        if (visit(cell)) return true;
      }
    }
    return false;
  }
  add(box: Box) {
    this.any(box, (cell) => !cell.push(box));
  }
  free(box: Box) {
    return !this.any(box, (cell) => cell.some((other) => box.x0 < other.x1 && box.x1 > other.x0 && box.y0 < other.y1 && box.y1 > other.y0));
  }
}

// An island's name tries the top of its ellipse first, then round it, and takes the first spot that hides no point or label.
const LABEL_ANGLES = [-90, ...Array.from({ length: 9 }, (_, i) => (i + 1) * 20).flatMap((d) => [-90 + d, -90 - d]), 90];
const TITLES_ZOOMED_OUT = 12;
const GROUP_SPACING = "1.7px";
const MARGIN = 80;

const labelFont = (node: MapNode, selected: boolean, size: number, scene: Scene) =>
  `${node.folder === null ? "italic " : ""}${selected ? 600 : 500} ${size}px ${scene.fonts.sans}`;
const groupFont = (scene: Scene) => `600 ${scene.compact ? 10 : 12}px ${scene.fonts.display}`;

const toScreen = (view: View) => ({ sx: (x: number) => x * view.k + view.x, sy: (y: number) => y * view.k + view.y });

// Text widths by font and text, kept across frames: measuring is the dear part of a label.
const widths = new Map<string, number>();
function widthOf(ctx: CanvasRenderingContext2D, font: string, text: string) {
  const key = `${font}|${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    if (widths.size > 5000) widths.clear();
    ctx.font = font;
    width = ctx.measureText(text).width;
    widths.set(key, width);
  }
  return width;
}

// Titles in priority order (the selected note, its neighbours, the most connected), sorted once per nodes and selection.
const ranking = new WeakMap<MapNode[], { selectedId: string | null; order: MapNode[] }>();
function rankedNodes(nodes: MapNode[], selectedId: string | null, near: Set<string>) {
  const cached = ranking.get(nodes);
  if (cached && cached.selectedId === selectedId) return cached.order;
  const order = [...nodes].sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || Number(near.has(b.id)) - Number(near.has(a.id)) || b.degree - a.degree);
  ranking.set(nodes, { selectedId, order });
  return order;
}

/**
 * Decides every label before anything is drawn: island names on their own island's edge, then note titles by
 * priority, each under its point or over it, or none when both spots are taken. Points are obstacles to every label.
 */
export function placeLabels(ctx: CanvasRenderingContext2D, scene: Scene, near: Set<string>, grounds: Island[]) {
  const { view, positions, selectedId } = scene;
  const { sx, sy } = toScreen(view);
  const onScreen = (x: number, y: number) => x > -MARGIN && x < scene.width + MARGIN && y > -MARGIN / 2 && y < scene.height + MARGIN / 2;
  const taken = new Taken();
  for (const node of scene.nodes) {
    const at = positions[node.id];
    if (!at || !onScreen(sx(at.x), sy(at.y))) continue;
    const r = screenRadius(node, scene) + 2;
    taken.add({ x0: sx(at.x) - r, y0: sy(at.y) - r, x1: sx(at.x) + r, y1: sy(at.y) + r });
  }

  // Titles first, by priority: a note's name matters more than an island's, which moves round its edge instead.
  const titles: { node: MapNode; x: number; y: number; size: number }[] = [];
  let hiding = false;
  let seen = 0;
  for (const node of rankedNodes(scene.nodes, selectedId, near)) {
    if (!positions[node.id]) continue;
    const important = node.id === selectedId || near.has(node.id);
    // Zoomed out, only the most connected notes are named.
    if (!important && (hiding || (view.k < 0.5 && ++seen > TITLES_ZOOMED_OUT))) continue;
    const [x, y] = [sx(positions[node.id].x), sy(positions[node.id].y)];
    if (!onScreen(x, y)) continue;
    const selected = node.id === selectedId;
    const fontSize = selected ? 15 : scene.compact ? 12 : 13;
    const half = widthOf(ctx, labelFont(node, selected, fontSize, scene), node.title) / 2 + 2;
    const r = screenRadius(node, scene);
    const [w, h] = [half * 2, fontSize + 2];
    // Below, above, right, left, then the four diagonals.
    const spots: Box[] = [
      { x0: x - half, y0: y + r + 7, x1: x + half, y1: y + r + 7 + h },
      { x0: x - half, y0: y - r - 7 - h, x1: x + half, y1: y - r - 7 },
      { x0: x + r + 6, y0: y - h / 2, x1: x + r + 6 + w, y1: y + h / 2 },
      { x0: x - r - 6 - w, y0: y - h / 2, x1: x - r - 6, y1: y + h / 2 },
      ...[1, -1].flatMap((side) => [1, -1].map((down) => ({ x0: x + side * (r + 4) - (side < 0 ? w : 0), y0: down > 0 ? y + r + 2 : y - r - 2 - h, x1: x + side * (r + 4) + (side > 0 ? w : 0), y1: down > 0 ? y + r + 2 + h : y - r - 2 })))
    ];
    const box = spots.find((candidate) => taken.free(candidate)) ?? (selected ? spots[0] : null);
    if (!box) {
      hiding = true;
      continue;
    }
    taken.add(box);
    titles.push({ node, x: (box.x0 + box.x1) / 2, y: box.y0 + 1, size: fontSize });
  }

  const groups: { folder: string; text: string; x: number; y: number }[] = [];
  const size = scene.compact ? 10 : 12;
  ctx.letterSpacing = GROUP_SPACING;
  for (const island of grounds) {
    const text = (island.folder === "" ? scene.rootName : island.folder).toUpperCase();
    const w = widthOf(ctx, groupFont(scene), text);
    const [cx, cy, rx, ry] = [sx(island.cx), sy(island.cy), island.rx * view.k, island.ry * view.k];
    // Inside the edge first, so the name never sits on the dashed line; outside it when the inside is full.
    const spots = [1, -1].flatMap((side) =>
      LABEL_ANGLES.map((deg) => {
        const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
        const x = cx + rx * cos - side * cos * Math.abs(cos) * (w / 2 + 6);
        const y = cy + ry * sin - side * sin * (size / 2 + 8);
        return { x, y, box: { x0: x - w / 2 - 4, y0: y - size / 2 - 3, x1: x + w / 2 + 4, y1: y + size / 2 + 3 } };
      }),
    );
    const spot = spots.find((candidate) => taken.free(candidate.box)) ?? spots[0];
    taken.add(spot.box);
    groups.push({ folder: island.folder, text, x: spot.x, y: spot.y });
  }
  ctx.letterSpacing = "0px";
  return { groups, titles };
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, positions, selectedId } = scene;
  const { sx, sy } = toScreen(view);
  ctx.clearRect(0, 0, scene.width, scene.height);

  const grounds = scene.groups ? islands(scene.nodes, positions) : [];
  for (const island of grounds) {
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
  }

  const near = new Set(selectedId ? [selectedId, ...(scene.nodes.find((node) => node.id === selectedId)?.neighbours ?? [])] : []);
  const labels = placeLabels(ctx, scene, near, grounds);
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
    const r = screenRadius(node, scene);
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
  }

  ctx.textAlign = "center";
  ctx.globalAlpha = 1;
  ctx.textBaseline = "middle";
  ctx.font = groupFont(scene);
  ctx.letterSpacing = GROUP_SPACING;
  for (const label of labels.groups) {
    ctx.fillStyle = folderColour(label.folder);
    ctx.fillText(label.text, label.x, label.y);
  }
  ctx.letterSpacing = "0px";
  ctx.textBaseline = "top";
  for (const { node, x, y, size } of labels.titles) {
    ctx.globalAlpha = selectedId === null || near.has(node.id) ? 1 : 0.5;
    ctx.font = labelFont(node, node.id === selectedId, size, scene);
    ctx.fillStyle = node.folder === null ? PENDING_TEXT : INK;
    ctx.fillText(node.title, x, y);
  }
  ctx.globalAlpha = 1;
}
