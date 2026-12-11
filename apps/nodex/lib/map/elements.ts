import { isDiaryFolder } from "@/lib/notes/diary";
import type { MapEdge, MapNode } from "./graph";

// RC-101: the map's elements for Cytoscape. Each folder is a compound node nested in its parent's; a folder left with
// one note and no subfolders gets no outline, its note joins the nearest folder above that has one. Pure and sorted,
// so the seeded layout sees the same input in the same order every time.

export type MapElement =
  | { group: "nodes"; classes: string; data: { id: string; parent?: string; label: string; folder: string; degree?: number; depth?: number } }
  | { group: "edges"; classes: string; data: { id: string; source: string; target: string } };

const TITLE_LENGTH = 32;

/** A title as drawn on the map: past 32 characters it ends in «…». */
export const clipTitle = (title: string) => (title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : title);

/** A folder's outline is named by the last segment of its path, in capitals («EDNET» for «Trabajo/Iridian/EdNet»). */
export const folderName = (folder: string, rootName: string) => (folder === "" ? rootName : (folder.split("/").pop() ?? folder)).toUpperCase();

export const folderId = (folder: string) => `folder:${folder}`;

const parentPath = (path: string) => (path === "" ? null : path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const depthOf = (path: string) => (path === "" ? 0 : path.split("/").length);

/**
 * The folders that keep an outline, each with the outlined folder it sits in (null at the top), and for every folder the
 * outlined one its notes are drawn in (null: none). The root holds its own notes only, never the top-level folders.
 */
export function outlines(folders: string[]) {
  const own = new Map<string, number>();
  for (const folder of folders) {
    for (let path: string | null = folder; path !== null && !own.has(path); path = parentPath(path)) own.set(path, 0);
    own.set(folder, own.get(folder)! + 1);
  }
  const paths = [...own.keys()].sort((a, b) => depthOf(b) - depthOf(a) || a.localeCompare(b));
  const notes = new Map(own);
  const subfolders = new Map<string, number>();
  const kept = new Set<string>();
  // Deepest first: a collapsed folder hands its note up, so a parent counts it before deciding for itself.
  for (const path of paths) {
    const count = notes.get(path)!;
    const keep = path === "" ? count >= 2 : count >= 2 || (subfolders.get(path) ?? 0) > 0;
    const parent = parentPath(path);
    if (keep) {
      kept.add(path);
      if (parent !== null && parent !== "") subfolders.set(parent, (subfolders.get(parent) ?? 0) + 1);
    } else if (parent !== null) notes.set(parent, notes.get(parent)! + count);
  }
  // A folder with no notes of its own round a single subfolder is drawn as one outline with both names («WORK / CLIENT»).
  const prefix = new Map<string, string[]>();
  const names = new Map<string, string[]>();
  for (const path of [...kept].sort((a, b) => depthOf(a) - depthOf(b) || a.localeCompare(b))) {
    if (path === "") continue;
    const segments = [...(prefix.get(path) ?? []), path.split("/").pop()!];
    const children = [...kept].filter((other) => other !== "" && parentPath(other) === path);
    if (notes.get(path) === 0 && children.length === 1) {
      kept.delete(path);
      prefix.set(children[0], segments);
    } else names.set(path, segments);
  }
  const outlined = (from: string | null): string | null => {
    for (let path = from; path !== null; path = parentPath(path)) if (kept.has(path)) return path;
    return null;
  };
  const drawnIn = (folder: string) => outlined(folder);
  const parentOf = new Map([...kept].map((path) => [path, path === "" ? null : (outlined(parentPath(path)) || null)]));
  return { parentOf, drawnIn, names };
}

export function mapElements(nodes: MapNode[], edges: MapEdge[], rootName: string): MapElement[] {
  const { parentOf, drawnIn, names } = outlines(nodes.map((node) => node.folder));
  const level = (path: string): number => (parentOf.get(path) ? 1 + level(parentOf.get(path)!) : 0);
  const folders: MapElement[] = [...parentOf].sort(([a], [b]) => a.localeCompare(b)).map(([path, parent]) => ({
    group: "nodes",
    classes: "folder",
    data: {
      id: folderId(path),
      ...(parent !== null && { parent: folderId(parent) }),
      label: path === "" ? folderName(path, rootName) : names.get(path)!.join(" / ").toUpperCase(),
      folder: path,
      depth: level(path),
    },
  }));
  const notes: MapElement[] = [...nodes].sort((a, b) => a.id.localeCompare(b.id)).map((node) => {
    const parent = drawnIn(node.folder);
    return { group: "nodes", classes: isDiaryFolder(node.folder) ? "note diary" : "note", data: { id: node.id, ...(parent !== null && { parent: folderId(parent) }), label: clipTitle(node.title), folder: node.folder, degree: node.degree } };
  });
  const folderOf = new Map(nodes.map((node) => [node.id, node.folder]));
  const outlineOf = (id: string) => drawnIn(folderOf.get(id)!);
  const lines: MapElement[] = edges
    .filter((edge) => folderOf.has(edge.from) && folderOf.has(edge.to))
    .map((edge) => ({
      group: "edges" as const,
      classes: [[edge.from, edge.to].some((id) => isDiaryFolder(folderOf.get(id)!)) && "diary", outlineOf(edge.from) !== outlineOf(edge.to) && "across"].filter(Boolean).join(" "),
      data: { id: `${edge.from}|${edge.to}`, source: edge.from, target: edge.to },
    }))
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  return [...folders, ...notes, ...lines];
}

/**
 * The order titles claim room in: the best-linked note of every outline first, then the second of every outline, and so
 * on, so zoomed out every folder shows some titles and none takes them all. Ties go by title, then id.
 */
export function labelOrder(nodes: MapNode[]): string[] {
  const { drawnIn } = outlines(nodes.map((node) => node.folder));
  const groups = new Map<string, MapNode[]>();
  for (const node of nodes) {
    const key = drawnIn(node.folder) ?? `~${node.folder}`;
    groups.set(key, [...(groups.get(key) ?? []), node]);
  }
  const ranked = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([, list]) => list.sort((a, b) => b.degree - a.degree || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)));
  const order: string[] = [];
  for (let rank = 0; order.length < nodes.length; rank++) for (const list of ranked) if (list[rank]) order.push(list[rank].id);
  return order;
}
