// The one place a folder's colour is written (docs/cerebro/DESIGN.md «Colour»).
export const ROOT_COLOUR = "#E5E7EB";

const NAMED: Record<string, string> = {
  Equipos: "#5EEAD4",
  Personal: "#7DB2FF",
  Compras: "#FDBA74",
  Diario: "#C4B5FD",
};

// Taken in creation order by every other folder.
const EXTRA = ["#F9A8D4", "#86EFAC", "#FDE047", "#67E8F9", "#FCA5A5", "#A5B4FC"] as const;

export type FolderRef = { path: string; createdAt: Date | string | number };

/**
 * A colour per top-level folder: the four named ones keep theirs, the rest take the next of `EXTRA` by
 * the order they were created, so a colour never changes once given. A subfolder wears its top folder's.
 * The empty path is the vault's root.
 */
export function assignFolderColours(folders: readonly FolderRef[]): Map<string, string> {
  const tops = new Map<string, number>();
  for (const { path, createdAt } of folders) {
    const top = path.split("/")[0];
    if (top === "" || top in NAMED) continue;
    const at = new Date(createdAt).getTime();
    tops.set(top, Math.min(tops.get(top) ?? at, at));
  }
  const order = [...tops].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([top]) => top);

  const colours = new Map<string, string>();
  for (const { path } of folders) {
    const top = path.split("/")[0];
    colours.set(path, top === "" ? ROOT_COLOUR : (NAMED[top] ?? EXTRA[order.indexOf(top) % EXTRA.length]));
  }
  return colours;
}
