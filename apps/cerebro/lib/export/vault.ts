export type VaultNote = { folder: string; title: string; body: string };
export type VaultFile = { path: string; data: Uint8Array };

const encoder = new TextEncoder();

/**
 * The files of an Obsidian vault, one per note, `Carpeta/Título.md`. The body is written as stored (RC-30).
 * The database refuses two titles equal ignoring case; if two arrive, the later gets ` (2)` so no file
 * overwrites another on a case-insensitive disk.
 */
export function vaultFiles(notes: readonly VaultNote[]): VaultFile[] {
  const taken = new Set<string>();
  return notes.map(({ folder, title, body }) => {
    const dir = folder === "" ? "" : `${folder}/`;
    let path = `${dir}${title}.md`;
    for (let n = 2; taken.has(path.toLowerCase()); n += 1) path = `${dir}${title} (${n}).md`;
    taken.add(path.toLowerCase());
    return { path, data: encoder.encode(body) };
  });
}

// What «Exportar» shows before the download: the notes, and the folders that hold at least one (the root is none).
export function vaultCounts(folders: readonly string[]): { notes: number; folders: number } {
  return { notes: folders.length, folders: new Set(folders.filter((folder) => folder !== "")).size };
}
