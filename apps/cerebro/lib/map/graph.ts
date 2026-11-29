// RC-32, RC-36: the map's nodes and edges, built from one read of the notes. Pure.
export const MAP_CAP = 2000;

export type NoteRow = {
  id: string;
  title: string;
  folder: string;
  linkTargets: string[];
  lead: string;
  savedAt: string;
  savedFrom: string;
};

// `folder` is null for a pending link (RC-03): a title some note links to and no note carries.
export type MapNode = {
  id: string;
  title: string;
  folder: string | null;
  degree: number;
  outCount: number;
  inCount: number;
  neighbours: string[];
  lead: string;
  savedAt: string | null;
  savedFrom: string | null;
};

export type MapEdge = { from: string; to: string; pending: boolean };

export type Graph = { nodes: MapNode[]; edges: MapEdge[]; pending: number; leftOut: number };

export const pendingId = (title: string) => `pending:${title.toLowerCase()}`;

function connect(rows: NoteRow[]): Omit<Graph, "leftOut"> {
  const byTitle = new Map(rows.map((row) => [row.title.toLowerCase(), row.id]));
  const nodes = new Map<string, MapNode>();
  const out = new Map<string, Set<string>>();
  const into = new Map<string, Set<string>>();
  const edges: MapEdge[] = [];
  const seen = new Set<string>();

  const add = (node: Omit<MapNode, "degree" | "outCount" | "inCount" | "neighbours">) => {
    nodes.set(node.id, { ...node, degree: 0, outCount: 0, inCount: 0, neighbours: [] });
    out.set(node.id, new Set());
    into.set(node.id, new Set());
  };
  for (const row of rows) add({ id: row.id, title: row.title, folder: row.folder, lead: row.lead, savedAt: row.savedAt, savedFrom: row.savedFrom });

  for (const row of rows) {
    for (const target of row.linkTargets) {
      const id = byTitle.get(target.toLowerCase()) ?? pendingId(target);
      if (id === row.id) continue;
      if (!nodes.has(id)) add({ id, title: target, folder: null, lead: "", savedAt: null, savedFrom: null });
      out.get(row.id)!.add(id);
      into.get(id)!.add(row.id);
      const pair = row.id < id ? `${row.id}|${id}` : `${id}|${row.id}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      edges.push({ from: row.id, to: id, pending: nodes.get(id)!.folder === null });
    }
  }

  for (const node of nodes.values()) {
    node.outCount = out.get(node.id)!.size;
    node.inCount = into.get(node.id)!.size;
    node.neighbours = [...new Set([...out.get(node.id)!, ...into.get(node.id)!])];
    node.degree = node.neighbours.length;
  }
  const list = [...nodes.values()];
  return { nodes: list, edges, pending: list.filter((node) => node.folder === null).length };
}

/** Over `cap` notes, keeps the most connected and counts the rest in `leftOut` (RC-36). */
export function buildGraph(rows: NoteRow[], cap = MAP_CAP): Graph {
  const full = connect(rows);
  if (rows.length <= cap) return { ...full, leftOut: 0 };
  const degree = new Map(full.nodes.map((node) => [node.id, node.degree]));
  const kept = [...rows].sort((a, b) => degree.get(b.id)! - degree.get(a.id)! || a.title.localeCompare(b.title)).slice(0, cap);
  return { ...connect(kept), leftOut: rows.length - cap };
}

/** The notes per folder, for the legend. */
export function folderCounts(nodes: MapNode[]): { folder: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const node of nodes) if (node.folder !== null) counts.set(node.folder, (counts.get(node.folder) ?? 0) + 1);
  return [...counts].map(([folder, count]) => ({ folder, count })).sort((a, b) => a.folder.localeCompare(b.folder));
}

export function relativeTime(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  for (const [unit, size] of [["day", 86400], ["hour", 3600], ["minute", 60]] as const) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(0, "second");
}
