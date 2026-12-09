import { plainLine } from "./excerpt";

export type SnippetPart = { text: string; match?: boolean };

// What `nodex.search` marks around a hit in the fragment it picked (see `sql.ts`).
const START = "<<~";
const STOP = "~>>";
// Stand-ins that travel through the Markdown clean-up and are split on after it.
const OPEN = "\u0001";
const CLOSE = "\u0002";

// A search hit's fragment as the words a person reads, the hit marked and «…» where the fragment is cut out of the note.
// `marked` is the fragment with the hit between START and STOP, and `at` where it begins in the body of `size` characters.
// The fold keeps the length, so a mark's place in the folded text is its place in `snippet`.
export function snippetParts(snippet: string, marked: string | null, at: number, size: number): SnippetPart[] {
  let text = snippet;
  if (marked !== null && marked.replaceAll(START, "").replaceAll(STOP, "").length === snippet.length) {
    let out = "";
    let from = 0;
    let cursor = 0;
    for (const piece of marked.split(START)) {
      const [hit, rest] = piece.includes(STOP) ? piece.split(STOP) : [null, piece];
      if (hit !== null) {
        out += snippet.slice(from, cursor) + OPEN + snippet.slice(cursor, cursor + hit.length) + CLOSE;
        cursor += hit.length;
        from = cursor;
      }
      cursor += rest.length;
    }
    text = out + snippet.slice(from);
  }
  const clean = text
    .split("\n")
    .map((line) => plainLine(line.replace(/^\s*(```|~~~).*$/, "")))
    .join(" ")
    .replace(/\[\[|\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const parts: SnippetPart[] = [];
  for (const [index, piece] of clean.split(OPEN).entries()) {
    const [hit, rest] = index === 0 ? [null, piece] : piece.split(CLOSE);
    if (hit) parts.push({ text: hit, match: true });
    if (rest) parts.push({ text: rest });
  }
  if (parts.length === 0) return parts;
  if (at > 0) parts[0] = { ...parts[0], text: `…${parts[0].text.trimStart()}` };
  if (at + snippet.length < size) parts[parts.length - 1] = { ...parts.at(-1)!, text: `${parts.at(-1)!.text.trimEnd()}…` };
  return parts;
}
