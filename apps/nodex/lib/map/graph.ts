// RC-99, RC-36: the map's nodes and edges, built from one read of the notes. Pure.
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

export type MapNode = {
  id: string;
  title: string;
  folder: string;
  degree: number;
  outCount: number;
  inCount: number;
  neighbours: string[];
  lead: string;
  savedAt: string;
  savedFrom: string;
};

export type MapEdge = { from: string; to: string };

export type Graph = { nodes: MapNode[]; edges: MapEdge[]; leftOut: number };

// A link to a title no note carries (RC-03) draws nothing: the note is not written yet. Nor does a link to a note the cap dropped.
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
      const id = byTitle.get(target.toLowerCase());
      if (id === undefined || id === row.id) continue;
      out.get(row.id)!.add(id);
      into.get(id)!.add(row.id);
      const pair = row.id < id ? `${row.id}|${id}` : `${id}|${row.id}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      edges.push({ from: row.id, to: id });
    }
  }

  for (const node of nodes.values()) {
    node.outCount = out.get(node.id)!.size;
    node.inCount = into.get(node.id)!.size;
    node.neighbours = [...new Set([...out.get(node.id)!, ...into.get(node.id)!])];
    node.degree = node.neighbours.length;
  }
  return { nodes: [...nodes.values()], edges };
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
  for (const node of nodes) counts.set(node.folder, (counts.get(node.folder) ?? 0) + 1);
  return [...counts].map(([folder, count]) => ({ folder, count })).sort((a, b) => a.folder.localeCompare(b.folder));
}
