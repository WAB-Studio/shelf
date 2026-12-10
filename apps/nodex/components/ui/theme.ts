// The one place a folder's colour is written (docs/nodex/DESIGN.md «Colour»).
export const ROOT_COLOUR = "#C3CFD3";

const NAMED = new Map([
  ["Equipos", "#8FBFA9"],
  ["Personal", "#9DB4D6"],
  ["Compras", "#D9B98A"],
  ["Diario", "#B6A9D6"],
  ["Ideas", "#D6A9C2"],
  ["Proyectos", "#A3C79A"],
  ["Finanzas", "#D6CB8F"],
  ["Trabajo", "#A9C0C6"],
]);

const EXTRA = ["#D6A9C2", "#A3C79A", "#D6CB8F", "#9FC4CC", "#D6A3A3", "#ABB2D9"] as const;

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
