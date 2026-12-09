import type { MapEdge, MapNode } from "@/lib/map/graph";
import { type Blob, blobs, type Point, type Positions } from "@/lib/map/layout";
import { isDiaryFolder } from "@/lib/notes/diary";
import { folderColour } from "./theme";

// The canvas drawing of the map (docs/nodex/DESIGN.md «Mapa»): sizes, glow and colours live here and nowhere else.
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

// The diary is drawn dimmed unless it is the selected note or beside it, so the notes written on purpose stand out.
const DIARY_ALPHA = 0.3;

/** How opaque a note's point and title are: dim when it is the diary or when a note is selected and this is not near it. */
export function pointAlpha(folder: string | null, near: boolean, selectedId: string | null): number {
  if (near) return 1;
  if (folder !== null && isDiaryFolder(folder)) return DIARY_ALPHA;
  return selectedId === null ? 1 : 0.5;
}

const PENDING = "#FBBF24";
const PENDING_TEXT = "#FCD34D";
const LINE = "#3A4A60";
const ACCENT = "#5EEAD4";
const INK = "#E6E9EF";
const BODY = "#B9C1CF";

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

export const colourOf = (node: MapNode) => (node.folder === null ? PENDING : folderColour(node.folder));

/** A point's diameter: 12 plus 5 per connection (4 and 10 on the phone). */
export const radiusOf = (node: MapNode, compact: boolean) => (compact ? 10 + 4 * node.degree : 12 + 5 * node.degree) / 2;

/** A point's radius on screen, never under 3 px. */
export const screenRadius = (node: MapNode, scene: Pick<Scene, "view" | "compact">) => Math.max(radiusOf(node, scene.compact) * scene.view.k, 3);

export type Insets = { top: number; right: number; bottom: number; left: number };

// The panels over the map: the search on top, the dock at the left, the toggles and the bar at the bottom.
export const mapInsets = (width: number): Insets =>
  width < 700 ? { top: 150, right: 20, bottom: 112, left: 20 } : { top: 88, right: 48, bottom: 88, left: 104 };

// An island's capital label, in screen pixels: it does not scale with the map, so the fit makes room for it.
const islandLabelWidth = (folder: string, count: number) => (folder.length + String(count).length + 1) * 10 + 16;

/** The view that shows every point, island and island label inside the panels; a map of one to three notes is not blown up. */
export function fitView(nodes: MapNode[], positions: Positions, width: number, height: number, inset: number | Insets = 40): View {
  const pad = typeof inset === "number" ? { top: inset, right: inset, bottom: inset, left: inset } : inset;
  const points = nodes.flatMap((node) => (positions[node.id] ? [positions[node.id]] : []));
  if (points.length === 0 || width === 0) return { x: width / 2, y: height / 2, k: 1 };
  const islands = blobs(nodes, positions);
  const outline = [...points, ...islands.flatMap((b) => b.outlines.flat())];
  const box = (k: number) => {
    const xs = outline.map((p) => p.x);
    const ys = outline.map((p) => p.y);
    const y1 = Math.max(...ys);
    let [x0, x1, y0] = [Math.min(...xs), Math.max(...xs), Math.min(...ys)];
    // Each label sits centred near its island's top; at scale k it reaches half its width either side.
    for (const island of islands) {
      const ring = island.outlines.flat();
      const ix = ring.map((p) => p.x);
      const centre = (Math.min(...ix) + Math.max(...ix)) / 2;
      const half = islandLabelWidth(island.folder, island.count) / 2 / k;
      x0 = Math.min(x0, centre - half);
      x1 = Math.max(x1, centre + half);
      y0 = Math.min(y0, Math.min(...ring.map((p) => p.y)) - 10 / k);
    }
    return { x0, x1, y0, y1 };
  };
  const cap = nodes.length <= 3 ? 1.2 : 2;
  const roomX = Math.max(width - pad.left - pad.right, 40);
  const roomY = Math.max(height - pad.top - pad.bottom, 40);
  const scale = (b: { x0: number; x1: number; y0: number; y1: number }) =>
    Math.min(cap, Math.max(0.1, Math.min(roomX / Math.max(b.x1 - b.x0, 1), roomY / Math.max(b.y1 - b.y0, 1))));
  // The labels' reach depends on the scale and the scale on the reach: two rounds settle it.
  let k = scale(box(1));
  const b = box(k);
  k = scale(b);
  return { k, x: pad.left + roomX / 2 - ((b.x0 + b.x1) / 2) * k, y: pad.top + roomY / 2 - ((b.y0 + b.y1) / 2) * k };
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

const TITLES_ZOOMED_OUT = 12;
const TITLES_ON_PHONE = 6;
const GROUP_SPACING = "1.7px";
const MARGIN = 80;

const labelFont = (node: MapNode, bold: boolean, size: number, scene: Scene) =>
  `${node.folder === null ? "italic " : ""}${bold ? 600 : 450} ${size}px ${scene.fonts.sans}`;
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
const ranking = new WeakMap<MapNode[], { selectedId: string | null; order: MapNode[]; hub: number }>();
function rankedNodes(nodes: MapNode[], selectedId: string | null, near: Set<string>) {
  const cached = ranking.get(nodes);
  if (cached && cached.selectedId === selectedId) return cached;
  const order = [...nodes].sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || Number(near.has(b.id)) - Number(near.has(a.id)) || b.degree - a.degree);
  // A hub is among the most connected sixth of the notes and has more than two links: its title is bold.
  const degrees = nodes.map((node) => node.degree).sort((a, b) => b - a);
  const entry = { selectedId, order, hub: Math.max(3, degrees[Math.max(0, Math.ceil(nodes.length / 6) - 1)] ?? 3) };
  ranking.set(nodes, entry);
  return entry;
}

const shapesOf = new WeakMap<Positions, { nodes: MapNode[]; signature: number; shapes: Blob[] }>();

/**
 * Decides every label before anything is drawn. Each island's name is reserved first, centred above its topmost
 * point; then note titles by priority, beside their point if they can, below or above or none when no spot is free;
 * then each island is shaped round its points, its title boxes and its name, so nothing sits outside its island.
 */
export function placeLabels(ctx: CanvasRenderingContext2D, scene: Scene, near: Set<string>) {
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
  // A box as the map units the island is shaped in: a line along its middle.
  const extra = new Map<string, Point[]>();
  // On a phone the map is drawn small and a title's box would string the island into beads: it hugs its points only.
  const shape = (folder: string | null, box: Box) => {
    if (folder === null || scene.compact) return;
    const spots = extra.get(folder) ?? [];
    extra.set(folder, spots);
    for (let x = box.x0; x < box.x1 + 20; x += 20) spots.push({ x: (Math.min(x, box.x1) - view.x) / view.k, y: ((box.y0 + box.y1) / 2 - view.y) / view.k });
  };

  const groups: { folder: string; text: string; x: number; y: number }[] = [];
  const size = scene.compact ? 10 : 12;
  ctx.letterSpacing = GROUP_SPACING;
  const members = new Map<string, MapNode[]>();
  for (const node of scene.nodes) if (node.folder !== null && positions[node.id]) members.set(node.folder, [...(members.get(node.folder) ?? []), node]);
  if (scene.groups) {
    for (const [folder, notes] of members) {
      const text = `${(folder === "" ? scene.rootName : folder).toUpperCase()}  ${notes.length}`;
      const w = widthOf(ctx, groupFont(scene), text);
      const top = notes.reduce((best, node) => (positions[node.id].y < positions[best.id].y ? node : best));
      const x = Math.min(Math.max(sx(positions[top.id].x), w / 2 + 8), scene.width - w / 2 - 8);
      const y = sy(positions[top.id].y) - screenRadius(top, scene) - size / 2 - 12;
      // Centred above the topmost point; sideways or higher only when that spot is taken.
      const spots = [0, 1, 2].flatMap((rung) => [0, 0.55, -0.55, 1.1, -1.1].map((side) => ({ x: x + side * w, y: y - rung * (size + 8) })));
      const boxOf = (c: Point): Box => ({ x0: c.x - w / 2 - 4, y0: c.y - size / 2 - 3, x1: c.x + w / 2 + 4, y1: c.y + size / 2 + 3 });
      const spot = spots.find((candidate) => taken.free(boxOf(candidate))) ?? spots[0];
      taken.add(boxOf(spot));
      shape(folder, boxOf(spot));
      groups.push({ folder, text, x: spot.x, y: spot.y });
    }
  }
  ctx.letterSpacing = "0px";

  const titles: { node: MapNode; x: number; y: number; size: number; bold: boolean }[] = [];
  let hiding = false;
  let seen = 0;
  const { order, hub } = rankedNodes(scene.nodes, selectedId, near);
  for (const node of order) {
    if (!positions[node.id]) continue;
    const important = node.id === selectedId || near.has(node.id);
    // Zoomed out, only the most connected notes are named.
    if (!important && (hiding || (view.k < 0.5 && ++seen > (scene.compact ? TITLES_ON_PHONE : TITLES_ZOOMED_OUT)))) continue;
    const [x, y] = [sx(positions[node.id].x), sy(positions[node.id].y)];
    if (!onScreen(x, y)) continue;
    const selected = node.id === selectedId;
    const bold = selected || node.degree >= hub;
    const fontSize = selected ? 15 : scene.compact ? 12 : 13;
    const half = widthOf(ctx, labelFont(node, bold, fontSize, scene), node.title) / 2 + 2;
    const r = screenRadius(node, scene);
    const [w, h] = [half * 2, fontSize + 2];
    // Beside the point first (right, left), then below, above and the four diagonals.
    const spots: Box[] = [
      { x0: x + r + 6, y0: y - h / 2, x1: x + r + 6 + w, y1: y + h / 2 },
      { x0: x - r - 6 - w, y0: y - h / 2, x1: x - r - 6, y1: y + h / 2 },
      { x0: x - half, y0: y + r + 7, x1: x + half, y1: y + r + 7 + h },
      { x0: x - half, y0: y - r - 7 - h, x1: x + half, y1: y - r - 7 },
      ...[1, -1].flatMap((side) => [1, -1].map((down) => ({ x0: x + side * (r + 4) - (side < 0 ? w : 0), y0: down > 0 ? y + r + 2 : y - r - 2 - h, x1: x + side * (r + 4) + (side > 0 ? w : 0), y1: down > 0 ? y + r + 2 + h : y - r - 2 })))
    ];
    const box = spots.find((candidate) => candidate.x0 >= 4 && candidate.x1 <= scene.width - 4 && taken.free(candidate)) ?? (selected ? spots[0] : null);
    if (!box) {
      hiding = true;
      continue;
    }
    taken.add(box);
    shape(node.folder, box);
    titles.push({ node, x: (box.x0 + box.x1) / 2, y: box.y0 + 1, size: fontSize, bold });
  }

  if (!scene.groups) return { groups, titles, shapes: [] as Blob[] };
  // The islands change only when a point or a title box moves in map units, not when the view pans.
  const signature = [...extra.values()].reduce((sum, spots) => sum + spots.reduce((inner, p) => inner + Math.round(p.x) * 3 + Math.round(p.y) * 7, spots.length), 0);
  const cached = shapesOf.get(positions);
  if (cached && cached.nodes === scene.nodes && cached.signature === signature) return { groups, titles, shapes: cached.shapes };
  const shapes = blobs(scene.nodes, positions, extra);
  shapesOf.set(positions, { nodes: scene.nodes, signature, shapes });
  return { groups, titles, shapes };
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, positions, selectedId } = scene;
  const { sx, sy } = toScreen(view);
  ctx.clearRect(0, 0, scene.width, scene.height);

  const near = new Set(selectedId ? [selectedId, ...(scene.nodes.find((node) => node.id === selectedId)?.neighbours ?? [])] : []);
  const labels = placeLabels(ctx, scene, near);
  for (const shape of labels.shapes) {
    const colour = folderColour(shape.folder);
    ctx.beginPath();
    for (const outline of shape.outlines) {
      outline.forEach((p, i) => (i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y))));
      ctx.closePath();
    }
    ctx.fillStyle = rgba(colour, 0.1);
    ctx.fill("evenodd");
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(colour, 0.5);
    ctx.stroke();
  }

  const folderOf = new Map(scene.nodes.map((node) => [node.id, node.folder]));
  for (const edge of scene.edges) {
    const a = positions[edge.from];
    const b = positions[edge.to];
    if (!a || !b) continue;
    const hot = edge.from === selectedId || edge.to === selectedId;
    ctx.beginPath();
    // A slight bend, so crossing links do not read as one straight line.
    const [x1, y1, x2, y2] = [sx(a.x), sy(a.y), sx(b.x), sy(b.y)];
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 - (y2 - y1) * 0.12, (y1 + y2) / 2 + (x2 - x1) * 0.12, x2, y2);
    ctx.setLineDash(edge.pending ? [5, 4] : []);
    ctx.lineWidth = hot ? 2 : 1;
    ctx.strokeStyle = edge.pending ? PENDING : hot ? ACCENT : LINE;
    const diary = [edge.from, edge.to].some((id) => isDiaryFolder(folderOf.get(id) ?? ""));
    ctx.globalAlpha = hot ? 0.95 : diary ? DIARY_ALPHA : 0.8;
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
    ctx.globalAlpha = pointAlpha(node.folder, near.has(node.id), selectedId);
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
  for (const { node, x, y, size, bold } of labels.titles) {
    ctx.globalAlpha = pointAlpha(node.folder, near.has(node.id), selectedId);
    ctx.font = labelFont(node, bold, size, scene);
    ctx.fillStyle = node.folder === null ? PENDING_TEXT : bold ? INK : BODY;
    ctx.fillText(node.title, x, y);
  }
  ctx.globalAlpha = 1;
}
