// The one place a folder's colour is written (docs/cerebro/DESIGN.md «Colour»).
export const ROOT_COLOUR = "#E5E7EB";

const NAMED = new Map([
  ["Equipos", "#5EEAD4"],
  ["Personal", "#7DB2FF"],
  ["Compras", "#FDBA74"],
  ["Diario", "#C4B5FD"],
  ["Ideas", "#F9A8D4"],
  ["Proyectos", "#86EFAC"],
  ["Finanzas", "#FDE047"],
  ["Trabajo", "#67E8F9"],
]);

const EXTRA = ["#F9A8D4", "#86EFAC", "#FDE047", "#67E8F9", "#FCA5A5", "#A5B4FC"] as const;

/**
 * A folder's colour: the root's, a named folder's own, or one of `EXTRA` fixed by the top folder's name, so it
 * never changes whatever other folders come and go. A subfolder wears its top folder's.
 */
export function folderColour(path: string): string {
  const top = path.split("/")[0];
  if (top === "") return ROOT_COLOUR;
  const named = NAMED.get(top);
  if (named) return named;
  let hash = 0;
  for (const char of top) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return EXTRA[hash % EXTRA.length];
}
