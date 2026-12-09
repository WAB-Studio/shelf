// RC-61, RC-63: the lines a version added and removed against the one before it. Free of the session so a test reads it.
import { matchLines } from "./blame";

export type DiffLine = { kind: "add" | "remove"; text: string };

/** The changed lines in reading order, each hunk's removals before its additions; a blank line is never shown. */
export function diffLines(prev: string, next: string): DiffLine[] {
  const before = prev.split("\n");
  const after = next.split("\n");
  const matched = matchLines(before, after);
  const lines: DiffLine[] = [];
  const keep = (kind: DiffLine["kind"], text: string) => {
    if (text.trim() !== "") lines.push({ kind, text });
  };
  let at = 0;
  let added: string[] = [];
  // The lines of `before` up to `stop` that no line of `after` continues are the removed ones.
  const settle = (stop: number) => {
    for (; at < stop; at++) keep("remove", before[at]);
    for (const text of added) keep("add", text);
    added = [];
  };
  after.forEach((text, index) => {
    if (matched[index] === -1) {
      added.push(text);
      return;
    }
    settle(matched[index]);
    at = matched[index] + 1;
  });
  settle(before.length);
  return lines;
}

/** How many lines the diff adds and how many it removes. */
export function diffCounts(lines: DiffLine[]): { added: number; removed: number } {
  const added = lines.filter((line) => line.kind === "add").length;
  return { added, removed: lines.length - added };
}
