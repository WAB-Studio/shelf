// RC-60: what «Por revisar» holds and how it is chosen. Free of the session so a test reads it.
import { agedRanges, lineDates, type Snapshot } from "./blame";
import { DIARY_FOLDER } from "./diary";

export const REVIEW_LIMIT = 10;
// A line older than this makes a state note worth a look.
export const STALE_DAYS = 90;

type Touched = { touched: Date };
export type ReviewItem =
  | ({ kind: "hint"; noteId: string; title: string; otherId: string; otherTitle: string } & Touched)
  | ({ kind: "stale"; noteId: string; title: string; lines: number; since: string } & Touched)
  | ({ kind: "replaced"; noteId: string; title: string; replacedId: string; replacedTitle: string; byId: string; byTitle: string } & Touched)
  | ({ kind: "pending"; noteId: string; title: string; targets: string[] } & Touched);

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A note whose title says it holds a state: a list of pending things, a status, a plan, decisions. */
export function isStateTitle(title: string): boolean {
  return /\b(pendientes?|estado|plan|decisiones)\b/.test(fold(title));
}

/** The diary is the person's own log and never asks for a review. */
export function isDiaryFolder(folder: string): boolean {
  return folder === DIARY_FOLDER || folder.startsWith(`${DIARY_FOLDER}/`);
}

/** The newest-touched items first, at most `limit`. */
export function chooseReview(items: ReviewItem[], limit = REVIEW_LIMIT): ReviewItem[] {
  return [...items].sort((a, b) => b.touched.getTime() - a.touched.getTime()).slice(0, limit);
}

/** The text lines of `body` last changed more than `days` ago, and the oldest date among them; null when none is. */
export function staleLines(body: string, history: Snapshot[], now: Date, days = STALE_DAYS): { lines: number; since: string } | null {
  const ranges = agedRanges(body, lineDates(history), now, days);
  if (ranges.length === 0) return null;
  const rows = body.split("\n");
  const lines = ranges.reduce((sum, range) => sum + rows.slice(range.from - 1, range.to).filter((row) => row.trim() !== "").length, 0);
  return { lines, since: ranges.map((range) => range.since).sort()[0] };
}

/** One key per item, stable between reads, for a list and for what a mail counts. */
export function reviewKey(item: ReviewItem): string {
  return item.kind === "hint" ? `hint:${item.noteId}:${item.otherId}` : item.kind === "replaced" ? `replaced:${item.noteId}:${item.replacedId}` : `${item.kind}:${item.noteId}`;
}
