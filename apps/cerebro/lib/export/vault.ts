export type VaultNote = { folder: string; title: string; body: string };
export type VaultFile = { path: string; data: Uint8Array };

const encoder = new TextEncoder();

// Windows refuses these as a name, with or without an extension, and a name ending in a dot or a space.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function safeSegment(segment: string): string {
  return RESERVED.test(segment) || /[. ]$/.test(segment) ? `${segment}_` : segment;
}

/**
 * The files of an Obsidian vault, one per note, `Carpeta/Título.md`. The body is written as stored (RC-30).
 * A segment Windows cannot name gets a trailing `_`. The database refuses two titles equal ignoring case and
 * stores them in NFC, so a collision never happens; if one arrives, the later gets ` (2)` so no file
 * overwrites another on a case-insensitive disk.
 */
export function vaultFiles(notes: readonly VaultNote[]): VaultFile[] {
  const taken = new Set<string>();
  return notes.map(({ folder, title, body }) => {
    const dir = folder === "" ? "" : `${folder.split("/").map(safeSegment).join("/")}/`;
    const name = safeSegment(title);
    let path = `${dir}${name}.md`;
    for (let n = 2; taken.has(path.normalize("NFC").toLowerCase()); n += 1) path = `${dir}${name} (${n}).md`;
    taken.add(path.normalize("NFC").toLowerCase());
    return { path, data: encoder.encode(body) };
  });
}
