// RC-59: the notes a note is joined to, from its own links and the links that reach it. Free of the session so a test reads it.

export type Direction = "out" | "in" | "both";
export type Neighbour = { id: string; title: string; direction: Direction; line: string };

type Titled = { id: string; title: string };

/**
 * The notes that link here come first, newest first, each with the line that holds its link; then the notes only this one
 * links to, in the order the body names them. A link to a title no note has is not a neighbour, nor is a link to itself.
 */
export function neighboursOf(note: Titled & { linkTargets: string[]; backlinks: (Titled & { line: string })[] }, notes: Titled[]): Neighbour[] {
  const byTitle = new Map(notes.map((entry) => [entry.title.toLowerCase(), entry]));
  const outgoing = new Map<string, Titled>();
  for (const target of note.linkTargets) {
    const found = byTitle.get(target.toLowerCase());
    if (found && found.id !== note.id) outgoing.set(found.id, found);
  }
  const incoming = note.backlinks.map((link) => ({ id: link.id, title: link.title, direction: (outgoing.has(link.id) ? "both" : "in") as Direction, line: link.line }));
  const seen = new Set(incoming.map((link) => link.id));
  const only = [...outgoing.values()].filter((link) => !seen.has(link.id)).map((link) => ({ id: link.id, title: link.title, direction: "out" as Direction, line: "" }));
  return [...incoming, ...only];
}
