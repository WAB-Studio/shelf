// RC-57: the day each line of a note was last introduced or changed, from the versions the note kept.

export type Snapshot = { body: string; savedAt: Date };
export type AgedRange = { from: number; to: number; since: string };

// The most versions walked, and the most cells of one diff; past either the line counts as written at that save.
export const MAX_VERSIONS = 200;
const MAX_CELLS = 4_000_000;

/** For each line of `next`, the index of the line of `prev` it continues, or -1 when the line is new. */
export function matchLines(prev: string[], next: string[]): number[] {
  const matched = new Array<number>(next.length).fill(-1);
  let head = 0;
  while (head < prev.length && head < next.length && prev[head] === next[head]) {
    matched[head] = head;
    head++;
  }
  let tail = 0;
  while (tail < prev.length - head && tail < next.length - head && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) {
    matched[next.length - 1 - tail] = prev.length - 1 - tail;
    tail++;
  }
  const n = prev.length - head - tail;
  const m = next.length - head - tail;
  if (n === 0 || m === 0 || n * m > MAX_CELLS) return matched;
  // Longest common subsequence of the middle, then walked back from its corner.
  const width = m + 1;
  const table = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = prev[head + i] === next[head + j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (prev[head + i] === next[head + j]) {
      matched[head + j] = head + i;
      i++;
      j++;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return matched;
}

/** The save each line of the last snapshot comes from, oldest snapshot first; a line carried through keeps its first date. */
export function lineDates(history: Snapshot[]): Date[] {
  const walked = history.slice(-MAX_VERSIONS);
  if (walked.length === 0) return [];
  let lines = walked[0].body.split("\n");
  let dates = lines.map(() => walked[0].savedAt);
  for (const { body, savedAt } of walked.slice(1)) {
    const next = body.split("\n");
    const matched = matchLines(lines, next);
    dates = matched.map((from) => (from === -1 ? savedAt : dates[from]));
    lines = next;
  }
  return dates;
}

const day = (date: Date) => date.toISOString().slice(0, 10);

/** The lines older than `minDays`, adjacent ones with one date merged; a blank line neither breaks a range nor starts one. Lines count from 1. */
export function agedRanges(body: string, dates: Date[], now: Date, minDays = 90): AgedRange[] {
  const lines = body.split("\n");
  const limit = now.getTime() - minDays * 86_400_000;
  const ranges: AgedRange[] = [];
  let open: AgedRange | null = null;
  lines.forEach((line, index) => {
    if (line.trim() === "") return;
    const date = dates[index];
    const since = date && date.getTime() < limit ? day(date) : null;
    if (since !== null && open?.since === since) open.to = index + 1;
    else {
      open = since === null ? null : { from: index + 1, to: index + 1, since };
      if (open) ranges.push(open);
    }
  });
  return ranges;
}
