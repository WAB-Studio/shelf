import "server-only";

import { withNodexDb } from "@/lib/session";
import { diffLines, type DiffLine } from "./diff";
import { excerpt } from "./excerpt";
import { chooseReview, isStateTitle, staleLines, type ReviewItem } from "./review";
import { changesSql, hintsSql, pendingSql, replacedSql, statesSql, type ChangeRow, type HintRow, type PendingRow, type ReplacedRow, type StateRow } from "./review-sql";

export type Change = { noteId: string; title: string; folder: string; version: number; savedAt: Date; created: boolean; diff: DiffLine[]; opening: string };

// RC-61, RC-72: the versions Claude saved in the last 14 days outside the diary, newest first, each against the version before it;
// a note's first version brings its opening instead of a diff of «+» alone.
export async function readChanges(): Promise<Change[]> {
  const rows = await withNodexDb((tx) => tx.execute<ChangeRow>(changesSql()));
  return rows.map((row) => ({
    noteId: row.note_id,
    title: row.title,
    folder: row.folder,
    version: row.version,
    savedAt: new Date(row.saved_at),
    created: row.version === 1,
    diff: diffLines(row.prev_body ?? "", row.body),
    opening: row.version === 1 ? excerpt(row.body.slice(0, 600), 240) : "",
  }));
}

// RC-60: what asks the person for a look, at most ten, the newest-touched first; one read of each kind, all at once.
export async function readReview(now: Date = new Date()): Promise<ReviewItem[]> {
  const [hints, states, replaced, pending] = await Promise.all([
    withNodexDb((tx) => tx.execute<HintRow>(hintsSql())),
    withNodexDb((tx) => tx.execute<StateRow>(statesSql())),
    withNodexDb((tx) => tx.execute<ReplacedRow>(replacedSql())),
    withNodexDb((tx) => tx.execute<PendingRow>(pendingSql())),
  ]);
  const items: ReviewItem[] = [
    ...hints.map((row): ReviewItem => ({ kind: "hint", noteId: row.id, title: row.title, otherId: row.other_id, otherTitle: row.other_title, touched: new Date(row.touched) })),
    ...states
      .filter((row) => isStateTitle(row.title))
      .flatMap((row): ReviewItem[] => {
        const history = [...row.versions.map((version) => ({ body: version.body, savedAt: new Date(version.savedAt) })), { body: row.body, savedAt: new Date(row.saved_at) }];
        const found = staleLines(row.body, history, now);
        return found ? [{ kind: "stale", noteId: row.id, title: row.title, lines: found.lines, since: found.since, touched: new Date(row.saved_at) }] : [];
      }),
    ...replaced.map((row): ReviewItem => ({ kind: "replaced", noteId: row.id, title: row.title, replacedId: row.replaced_id, replacedTitle: row.replaced_title, byId: row.by_id, byTitle: row.by_title, touched: new Date(row.touched) })),
    ...pending.map((row): ReviewItem => ({ kind: "pending", noteId: row.id, title: row.title, folder: row.folder, targets: row.targets, touched: new Date(row.touched) })),
  ];
  return chooseReview(items);
}
