import type { MapEdge, MapNode } from "@/lib/map/graph";
import { type Blob, blobs, pointRadius, type Positions } from "@/lib/map/layout";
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
  // The scale «Centrar» gives this map: the levels of detail follow the zoom relative to it. Unset, the view is the fit.
  fitK?: number;
  width: number;
  height: number;
  compact: boolean;
  fonts: { sans: string; display: string };
  // The theme's inks for lines and titles, read off the page; unset, the dark theme's.
  ink?: Ink;
  rootName: string;
  // The panel over the map (the note card or sheet) in canvas pixels: no label goes under it.
  cover?: Box | null;
};

// The diary is drawn dimmed unless it is the selected note or beside it, so the notes written on purpose stand out.
const DIARY_ALPHA = 0.3;

/** How opaque a note's point and title are: dim when it is the diary or when a note is selected and this is not near it. */
export function pointAlpha(folder: string | null, near: boolean, selectedId: string | null): number {
  if (near) return 1;
  if (folder !== null && isDiaryFolder(folder)) return DIARY_ALPHA;
  return selectedId === null ? 1 : 0.5;
}

const PENDING = "#D9B98A";

// `island`, when set, names every island in one ink instead of its folder's colour (the light theme's pastel would not read).
// `darken` (0 to 1) mixes a folder's pastel toward `ink` for the points, so they hold 3:1 on the light field.
export type Ink = { line: string; accent: string; ink: string; body: string; pendingText: string; island?: string; darken?: number };
const DARK_INK: Ink = { line: "#3A4957", accent: "#A9C0C6", ink: "#E6ECEE", body: "#C3CFD3", pendingText: "#E6C98F" };

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

// `hex` moved `t` of the way toward `to`, both "#rrggbb".
const mix = (hex: string, to: string, t: number) => {
  const [a, b] = [parseInt(hex.slice(1), 16), parseInt(to.slice(1), 16)];
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, "0")}`;
};

export const colourOf = (node: MapNode) => (node.folder === null ? PENDING : folderColour(node.folder));

/** A point's diameter: 12 plus 5 per connection (4 and 10 on the phone). */
export const radiusOf = (node: MapNode, compact: boolean) => (compact ? Math.min(5 + 2.5 * Math.sqrt(node.degree), 17) : pointRadius(node.degree));

/** A point's radius on screen, never under 3 px. */
export const screenRadius = (node: MapNode, scene: Pick<Scene, "view" | "compact">) => Math.max(radiusOf(node, scene.compact) * scene.view.k, 3);

export type Insets = { top: number; right: number; bottom: number; left: number };

// The panels over the map: the zoom at the right, the search on top and, on a phone, the bar below (the zoom sits at the right there too).
// The search sits in this same free area (map.module.css `.top`), so the search, the fit and the window share one centre.
export const mapInsets = (width: number): Insets =>
  width < 700 ? { top: 84, right: 64, bottom: 112, left: 20 } : { top: 88, right: 104, bottom: 88, left: 32 };

// The rectangle a label may sit in: the free area, with its top reaching just under the search.
const labelArea = (width: number, height: number): Box => {
  const inset = mapInsets(width);
  return { x0: inset.left, y0: inset.top - 20, x1: width - inset.right, y1: height - inset.bottom };
};

/** An island's name: the last segment of its folder path, in capitals («EDNET» for «Trabajo/Iridian/EdNet»). */
export const islandName = (folder: string, rootName: string) => (folder === "" ? rootName : (folder.split("/").pop() ?? folder)).toUpperCase();

const TITLES_ZOOMED_OUT = 8;
const TITLES_ON_PHONE = 5;

// Levels of detail, by the zoom relative to the fit (1 is the overview). A subfolder's island and name fade in over
// `FADE` from `SUB_ZOOM`; each level below it starts `DEPTH_STEP` times further in.
const SUB_ZOOM = 1.35;
const DEPTH_STEP = 1.9;
const FADE = 0.5;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** How present a folder's island and name are, 0 to 1, at `zoom` times the fit: a top-level folder always, a deeper one as the zoom passes its level. */
export const depthAlpha = (depth: number, zoom: number) => (depth <= 0 ? 1 : clamp01((zoom - SUB_ZOOM * DEPTH_STEP ** (depth - 1)) / FADE));

/**
 * The islands drawn, and named, at `zoom` times the fit: every one whose level the zoom has reached, and those on
 * `chain` (the selected note's folder and its ancestors) at least to the point of being read.
 */
export function folderLevels(folders: { folder: string; depth: number }[], zoom: number, chain: Set<string>) {
  return folders.flatMap(({ folder, depth }) => {
    const alpha = Math.max(depthAlpha(depth, zoom), chain.has(folder) ? 1 : 0);
    return alpha > 0 ? [{ folder, depth, alpha }] : [];
  });
}

/** How many notes are named at `zoom` times the fit, besides the selected one and its neighbours: a few overview, more as the map grows. */
export const titleLimit = (zoom: number, compact: boolean) => Math.ceil((compact ? TITLES_ON_PHONE : TITLES_ZOOMED_OUT) * Math.max(1, zoom) ** 2);

const TITLE_LENGTH = 32;

/** A title as drawn on the canvas: past 32 characters it ends in «…». */
export const clipTitle = (title: string) => (title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : title);

// An island name's width in screen pixels: it does not scale with the map, so the fit makes room for it.
const islandLabelWidth = (name: string) => name.length * 10 + 16;

/** The view that shows every point, island and island label inside the panels; a map of one to three notes is not blown up. */
export function fitView(nodes: MapNode[], positions: Positions, width: number, height: number, inset: number | Insets = 40, rootName = "Raíz"): View {
  const pad = typeof inset === "number" ? { top: inset, right: inset, bottom: inset, left: inset } : inset;
  const points = nodes.flatMap((node) => (positions[node.id] ? [positions[node.id]] : []));
  if (points.length === 0 || width === 0) return { x: width / 2, y: height / 2, k: 1 };
  const islands = blobs(nodes, positions, undefined, 0);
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
      const half = islandLabelWidth(islandName(island.folder, rootName)) / 2 / k;
      x0 = Math.min(x0, centre - half);
      x1 = Math.max(x1, centre + half);
      y0 = Math.min(y0, Math.min(...ring.map((p) => p.y)) - 24 / k);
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

const shapesOf = new WeakMap<Positions, { nodes: MapNode[]; shapes: Blob[] }>();

// The islands change only when a point moves in map units, not when the view pans. Labels never shape them.
function shapesFor(scene: Scene) {
  const cached = shapesOf.get(scene.positions);
  if (cached && cached.nodes === scene.nodes) return cached.shapes;
  const shapes = blobs(scene.nodes, scene.positions);
  shapesOf.set(scene.positions, { nodes: scene.nodes, shapes });
  return shapes;
}

/**
 * Decides every label before anything is drawn. Each island's name is reserved first, centred on the top of its
 * outline and never outside the free area; then note titles by priority, beside their point if they can, below or
 * above, and left out when no spot is free. The islands are shaped by the points alone.
 */
export function placeLabels(ctx: CanvasRenderingContext2D, scene: Scene, near: Set<string>) {
  const { view, positions, selectedId } = scene;
  const { sx, sy } = toScreen(view);
  const onScreen = (x: number, y: number) => x > -MARGIN && x < scene.width + MARGIN && y > -MARGIN / 2 && y < scene.height + MARGIN / 2;
  const area = labelArea(scene.width, scene.height);
  const inside = (box: Box) => box.x0 >= area.x0 && box.x1 <= area.x1 && box.y0 >= area.y0 && box.y1 <= area.y1;
  const taken = new Taken();
  if (scene.cover) taken.add(scene.cover);
  for (const node of scene.nodes) {
    const at = positions[node.id];
    if (!at || !onScreen(sx(at.x), sy(at.y))) continue;
    const r = screenRadius(node, scene) + 2;
    taken.add({ x0: sx(at.x) - r, y0: sy(at.y) - r, x1: sx(at.x) + r, y1: sy(at.y) + r });
  }

  const shapes = scene.groups ? shapesFor(scene) : [];
  const groups: { folder: string; text: string; x: number; y: number; alpha: number }[] = [];
  const zoom = view.k / (scene.fitK ?? view.k);
  const chain = new Set((scene.nodes.find((node) => node.id === selectedId)?.folder ?? "").split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/")));
  const levels = new Map(folderLevels(shapes, zoom, chain).map((level) => [level.folder, level.alpha]));
  const size = scene.compact ? 10 : 12;
  ctx.letterSpacing = GROUP_SPACING;
  for (const shape of shapes) {
    const alpha = levels.get(shape.folder);
    if (alpha === undefined) continue;
    const text = islandName(shape.folder, scene.rootName);
    const w = widthOf(ctx, groupFont(scene), text);
    const ring = shape.outlines.flat().map((p) => ({ x: sx(p.x), y: sy(p.y) }));
    if (ring.length === 0) continue;
    const [minX, maxX] = [Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x))];
    const top = ring.reduce((best, p) => (p.y < best.y ? p : best));
    // Hugging the outline's top; sideways or one rung higher only when that spot is taken.
    const spots = [0, 1].flatMap((rung) => [0, 0.55, -0.55, 1.1, -1.1].map((side) => ({ x: top.x + side * w, rung })));
    for (const spot of spots) {
      const x = Math.min(Math.max(spot.x, area.x0 + w / 2 + 4), area.x1 - w / 2 - 4);
      const reach = ring.filter((p) => Math.abs(p.x - x) <= w / 2);
      const y = Math.min(...(reach.length > 0 ? reach : ring).map((p) => p.y)) - 8 - size / 2 - spot.rung * (size + 8);
      const box: Box = { x0: x - w / 2 - 4, y0: y - size / 2 - 3, x1: x + w / 2 + 4, y1: y + size / 2 + 3 };
      if (box.x1 <= minX || box.x0 >= maxX || !inside(box) || !taken.free(box)) continue;
      taken.add(box);
      groups.push({ folder: shape.folder, text, x, y, alpha });
      break;
    }
  }
  ctx.letterSpacing = "0px";

  const titles: { node: MapNode; text: string; x: number; y: number; size: number; bold: boolean }[] = [];
  const limit = titleLimit(zoom, scene.compact);
  let plain = 0;
  const { order, hub } = rankedNodes(scene.nodes, selectedId, near);
  for (const node of order) {
    if (!positions[node.id]) continue;
    const selected = node.id === selectedId;
    // Zoomed out, only so many of the most connected notes are named; the selected note and its neighbours always are.
    if (!selected && !near.has(node.id) && plain >= limit) continue;
    const [x, y] = [sx(positions[node.id].x), sy(positions[node.id].y)];
    if (!onScreen(x, y)) continue;
    const bold = selected || node.degree >= hub;
    const fontSize = selected ? 15 : scene.compact ? 12 : 13;
    const text = clipTitle(node.title);
    const half = widthOf(ctx, labelFont(node, bold, fontSize, scene), text) / 2 + 2;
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
    // The selected note is named even where a spot is crowded: it takes the first spot on the canvas, clear of the card if one is.
    const onCanvas = (candidate: Box) => candidate.x0 >= 4 && candidate.x1 <= scene.width - 4 && candidate.y0 >= 0 && candidate.y1 <= scene.height;
    const clearOfCard = (candidate: Box) => !scene.cover || candidate.x0 >= scene.cover.x1 || candidate.x1 <= scene.cover.x0 || candidate.y0 >= scene.cover.y1 || candidate.y1 <= scene.cover.y0;
    const box =
      spots.find((candidate) => inside(candidate) && taken.free(candidate)) ??
      (selected ? (spots.find((candidate) => onCanvas(candidate) && clearOfCard(candidate)) ?? spots.find(onCanvas) ?? spots[0]) : null);
    if (!box) continue;
    taken.add(box);
    if (!selected && !near.has(node.id)) plain++;
    titles.push({ node, text, x: (box.x0 + box.x1) / 2, y: box.y0 + 1, size: fontSize, bold });
  }
  return { groups, titles, shapes: shapes.filter((shape) => levels.has(shape.folder)).map((shape) => ({ shape, alpha: levels.get(shape.folder)! })) };
}

export type Bundle = { from: string; to: string; count: number; a: { x: number; y: number }; b: { x: number; y: number } };

// RC-96: links between two top-level islands drawn as one bundle from centre to centre, its count setting the width.
// A pending link stays a line of its own: its far end is no island.
export function islandBundles(nodes: MapNode[], edges: MapEdge[], positions: Positions): Bundle[] {
  const islandOf = new Map(nodes.map((node) => [node.id, (node.folder ?? "").split("/")[0]]));
  const sums = new Map<string, { x: number; y: number; n: number }>();
  for (const node of nodes) {
    const at = positions[node.id];
    if (!at || node.folder === null) continue;
    const island = islandOf.get(node.id)!;
    const sum = sums.get(island) ?? { x: 0, y: 0, n: 0 };
    sums.set(island, { x: sum.x + at.x, y: sum.y + at.y, n: sum.n + 1 });
  }
  const counts = new Map<string, number>();
  for (const edge of edges) {
    if (edge.pending) continue;
    const [from, to] = [islandOf.get(edge.from), islandOf.get(edge.to)];
    if (from === undefined || to === undefined || from === to) continue;
    const key = JSON.stringify([from, to].sort());
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const centre = (island: string) => {
    const sum = sums.get(island)!;
    return { x: sum.x / sum.n, y: sum.y / sum.n };
  };
  return [...counts].flatMap(([key, count]) => {
    const [from, to] = JSON.parse(key) as [string, string];
    return sums.has(from) && sums.has(to) ? [{ from, to, count, a: centre(from), b: centre(to) }] : [];
  });
}

/** A bundle's width in pixels: one link is a fine line, each doubling adds a step, and it stops at 9. */
export const bundleWidth = (count: number) => Math.min(1.5 + Math.log2(count) * 1.6, 9);

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, positions, selectedId } = scene;
  const { sx, sy } = toScreen(view);
  ctx.clearRect(0, 0, scene.width, scene.height);

  const near = new Set(selectedId ? [selectedId, ...(scene.nodes.find((node) => node.id === selectedId)?.neighbours ?? [])] : []);
  const labels = placeLabels(ctx, scene, near);
  for (const { shape, alpha } of labels.shapes) {
    const colour = folderColour(shape.folder);
    const nested = shape.depth > 0;
    ctx.beginPath();
    for (const outline of shape.outlines) {
      outline.forEach((p, i) => (i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y))));
      ctx.closePath();
    }
    ctx.fillStyle = rgba(colour, (nested ? 0.07 : 0.1) * alpha);
    ctx.fill("evenodd");
    ctx.lineWidth = nested ? 1 : 1.5;
    ctx.strokeStyle = rgba(colour, (nested ? 0.38 : 0.5) * alpha);
    ctx.stroke();
  }

  const folderOf = new Map(scene.nodes.map((node) => [node.id, node.folder]));
  for (const bundle of islandBundles(scene.nodes, scene.edges, positions)) {
    const [x1, y1, x2, y2] = [sx(bundle.a.x), sy(bundle.a.y), sx(bundle.b.x), sy(bundle.b.y)];
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 - (y2 - y1) * 0.15, (y1 + y2) / 2 + (x2 - x1) * 0.15, x2, y2);
    ctx.setLineDash([]);
    ctx.lineWidth = bundleWidth(bundle.count);
    ctx.strokeStyle = (scene.ink ?? DARK_INK).line;
    ctx.globalAlpha = selectedId ? 0.15 : 0.35;
    ctx.stroke();
  }
  const islandOf = (id: string) => (folderOf.get(id) ?? "").split("/")[0];
  for (const edge of scene.edges) {
    const a = positions[edge.from];
    const b = positions[edge.to];
    if (!a || !b) continue;
    const hot = edge.from === selectedId || edge.to === selectedId;
    // Between islands only the bundle speaks, unless the link is the chosen note's.
    if (!hot && !edge.pending && islandOf(edge.from) !== islandOf(edge.to)) continue;
    ctx.beginPath();
    // A slight bend, so crossing links do not read as one straight line.
    const [x1, y1, x2, y2] = [sx(a.x), sy(a.y), sx(b.x), sy(b.y)];
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 - (y2 - y1) * 0.12, (y1 + y2) / 2 + (x2 - x1) * 0.12, x2, y2);
    ctx.setLineDash(edge.pending ? [5, 4] : []);
    ctx.lineWidth = hot ? 2 : 1;
    ctx.strokeStyle = edge.pending ? PENDING : hot ? (scene.ink ?? DARK_INK).accent : (scene.ink ?? DARK_INK).line;
    const diary = [edge.from, edge.to].some((id) => isDiaryFolder(folderOf.get(id) ?? ""));
    ctx.globalAlpha = hot ? 0.95 : diary ? DIARY_ALPHA : 0.8;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const node of scene.nodes) {
    const at = positions[node.id];
    if (!at) continue;
    const selected = node.id === selectedId;
    const darken = scene.ink?.darken ?? 0;
    const colour = darken > 0 && node.folder !== null && /^#[0-9a-f]{6}$/i.test(scene.ink!.ink) ? mix(colourOf(node), scene.ink!.ink, darken) : colourOf(node);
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
    ctx.globalAlpha = label.alpha;
    ctx.fillStyle = scene.ink?.island || folderColour(label.folder);
    ctx.fillText(label.text, label.x, label.y);
  }
  ctx.globalAlpha = 1;
  ctx.letterSpacing = "0px";
  ctx.textBaseline = "top";
  for (const { node, text, x, y, size, bold } of labels.titles) {
    ctx.globalAlpha = pointAlpha(node.folder, near.has(node.id), selectedId);
    ctx.font = labelFont(node, bold, size, scene);
    const ink = scene.ink ?? DARK_INK;
    ctx.fillStyle = node.folder === null ? ink.pendingText : bold ? ink.ink : ink.body;
    ctx.fillText(text, x, y);
  }
  ctx.globalAlpha = 1;
}
