// «Notas» groups a folder's descendants under it: with no folder chosen, one group per top-level folder; inside a
// chosen folder, one for its own notes and one per child folder.

/** The group a note's folder falls in when looking at `base` ("" is everything). */
export function groupOf(folder: string, base: string): string {
  if (folder === base) return base;
  const rest = base === "" ? folder : folder.slice(base.length + 1);
  const next = rest.split("/")[0];
  return base === "" ? next : `${base}/${next}`;
}

/** Whether `folder` is `group` or lies under it. */
export const isUnder = (folder: string, group: string) => folder === group || (group !== "" && folder.startsWith(`${group}/`));

/** The child folders of `group` that hold notes, by full path, sorted. */
export function childrenOf(group: string, folders: string[]): string[] {
  const children = new Set(folders.filter((folder) => folder !== group && isUnder(folder, group)).map((folder) => groupOf(folder, group)));
  return [...children].sort((a, b) => a.localeCompare(b));
}

/** A folder named from inside `group`: «Turno» for «Proyectos/Turno» under «Proyectos». */
export const relativeTo = (folder: string, group: string) => (group === "" || folder === group ? folder : folder.slice(group.length + 1));
