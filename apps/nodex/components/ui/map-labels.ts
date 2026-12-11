import type { Core } from "cytoscape";

import { isDiaryFolder } from "@/lib/notes/diary";
import { type Hull, screenBox } from "./map-hulls";
import { FOLDER_SIZE, type Ink, TITLE_ROOM, TITLE_SIZE } from "./map-style";
import { folderColour } from "./theme";

// RC-102: the outlines' names and the notes' titles, drawn over the map at a steady size. A title takes its room in `order` (labelOrder) and is
// left out where it would cover a point, an outline's name, the card or a title already placed; zooming in makes room,
// so more appear. The selected note, its neighbours and the one under the pointer are always named.

export type Box = { x0: number; y0: number; x1: number; y1: number };

export type LabelScene = {
  order: string[];
  selectedId: string | null;
  hoveredId: string | null;
  near: Set<string>;
  cover: Box | null;
  ink: Ink;
  hulls: Hull[];
};

const meets = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

// Boxes hashed into 64 px cells, so a title is tested only against the boxes near it.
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
    return !this.any(box, (cell) => cell.some((other) => meets(box, other)));
  }
}

// Text widths by font and text, kept across frames: measuring is the dear part of a title.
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

export function drawLabels(cy: Core, canvas: HTMLCanvasElement, scene: LabelScene) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = canvas.width / Math.max(width, 1);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const onScreen = (x: number, y: number) => x > -80 && x < width + 80 && y > -40 && y < height + 40;

  const taken = new Taken();
  if (scene.cover) taken.add(scene.cover);
  // Each outline's name sits centred just above its blob, parents first; it depends on the outline alone, so
  // choosing a note never moves it.
  const names: { text: string; x: number; y: number; room: Box; colour: string }[] = [];
  const nameFont = `600 ${FOLDER_SIZE}px ${scene.ink.display}`;
  ctx.letterSpacing = "1.5px";
  const boxes = new Map<string, Box>();
  for (const hull of scene.hulls) {
    const box = screenBox(cy, hull);
    boxes.set(hull.id, box);
    const x = (box.x0 + box.x1) / 2;
    const w = widthOf(ctx, nameFont, hull.label) + 6;
    // Above the blob; when a parent's name already sits there, a step lower, inside the blob's top.
    const spots = [0, 1, 2].map((step) => box.y0 - FOLDER_SIZE / 2 - 3 + step * (FOLDER_SIZE + 4)).map((y) => ({ y, room: { x0: x - w / 2, y0: y - FOLDER_SIZE / 2 - 2, x1: x + w / 2, y1: y + FOLDER_SIZE / 2 + 2 } }));
    const { y, room } = spots.find((spot) => names.every((name) => !meets(name.room, spot.room))) ?? spots[0];
    if (!onScreen(x, y)) continue;
    taken.add(room);
    names.push({ text: hull.label, x, y, room, colour: scene.ink.island || folderColour(hull.folder) });
  }
  ctx.letterSpacing = "0px";
  const notes = new Map<string, { x: number; y: number; r: number; title: string; folder: string; within: Box | null }>();
  cy.nodes(".note").forEach((node) => {
    const { x, y } = node.renderedPosition();
    const r = node.renderedWidth() / 2;
    notes.set(node.id(), { x, y, r, title: node.data("label"), folder: node.data("folder"), within: boxes.get(node.data("parent")) ?? null });
    if (onScreen(x, y)) taken.add({ x0: x - r - 2, y0: y - r - 2, x1: x + r + 2, y1: y + r + 2 });
  });

  const forced = [scene.selectedId, scene.hoveredId, ...scene.near].filter((id): id is string => id !== null);
  const queue = [...new Set([...forced, ...scene.order])];
  const always = new Set(forced);
  const placed: { text: string; x: number; y: number; font: string; strong: boolean; alpha: number }[] = [];
  for (const id of queue) {
    const note = notes.get(id);
    if (!note || !onScreen(note.x, note.y)) continue;
    const chosen = id === scene.selectedId;
    const size = chosen ? 15 : Math.round(Math.min(TITLE_SIZE, Math.max(10, TITLE_ROOM * cy.zoom())));
    const font = `${chosen ? 600 : 450} ${size}px ${scene.ink.sans}`;
    const w = widthOf(ctx, font, note.title) + 4;
    const h = size + 2;
    const { x, y, r } = note;
    // Right of the point first, then left, below and above.
    const spots: Box[] = [
      { x0: x + r + 6, y0: y - h / 2, x1: x + r + 6 + w, y1: y + h / 2 },
      { x0: x - r - 6 - w, y0: y - h / 2, x1: x - r - 6, y1: y + h / 2 },
      { x0: x - w / 2, y0: y + r + 5, x1: x + w / 2, y1: y + r + 5 + h },
      { x0: x - w / 2, y0: y - r - 5 - h, x1: x + w / 2, y1: y - r - 5 },
    ];
    // A title stays on screen and inside its own folder's outline; where it does not fit yet, zooming in makes room.
    const inside = (spot: Box) => !note.within || (spot.x0 >= note.within.x0 - 6 && spot.x1 <= note.within.x1 + 6 && spot.y0 >= note.within.y0 - 6 && spot.y1 <= note.within.y1 + 6);
    const onCanvas = (spot: Box) => spot.x0 >= 4 && spot.x1 <= width - 4 && spot.y0 >= 0 && spot.y1 <= height;
    const fits = (spot: Box) => onCanvas(spot) && inside(spot);
    const box = spots.find((spot) => fits(spot) && taken.free(spot)) ?? (always.has(id) ? (spots.find(onCanvas) ?? spots[0]) : null);
    if (!box) continue;
    taken.add(box);
    const alpha = scene.near.has(id) || id === scene.hoveredId ? 1 : isDiaryFolder(note.folder) ? 0.3 : scene.selectedId ? 0.5 : 1;
    placed.push({ text: note.title, x: box.x0 + 2, y: (box.y0 + box.y1) / 2, font, strong: chosen || always.has(id), alpha });
  }

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = nameFont;
  ctx.letterSpacing = "1.5px";
  for (const name of names) {
    ctx.fillStyle = name.colour;
    ctx.fillText(name.text, name.x, name.y);
  }
  ctx.letterSpacing = "0px";
  ctx.textAlign = "left";
  for (const label of placed) {
    ctx.globalAlpha = label.alpha;
    ctx.font = label.font;
    ctx.fillStyle = label.strong ? scene.ink.ink : scene.ink.body;
    ctx.fillText(label.text, label.x, label.y);
  }
  ctx.globalAlpha = 1;
}
