import "server-only";

import { sql } from "drizzle-orm";

import { withCerebroDb } from "@/lib/session";
import { SEARCH_LIMIT, type NoteFilter } from "./params";
import { narrowing, searchSelect } from "./sql";

export type IndexEntry = { id: string; title: string; folder: string; tags: string[]; savedAt: Date; size: number };
export type SearchHit = IndexEntry & { snippet: string };

type Narrow = Pick<NoteFilter, "folder" | "tag">;
type Row = { id: string; title: string; folder: string; tags: string[]; saved_at: Date | string; size: number };

const entry = (row: Row): IndexEntry => ({
  id: row.id,
  title: row.title,
  folder: row.folder,
  tags: row.tags,
  savedAt: new Date(row.saved_at),
  size: row.size,
});

// RC-14: every live note, newest first, in one round trip.
export function readIndex(narrow: Narrow): Promise<IndexEntry[]> {
  return withCerebroDb((tx) =>
    tx
      .execute<Row>(
        sql`select k.id, k.title, k.folder, k.tags, k.saved_at, char_length(k.body) as size
              from cerebro.notes k
             where k.deleted_at is null ${narrowing(narrow)}
             order by k.saved_at desc`,
      )
      .then((rows) => rows.map(entry)),
  );
}

// RC-13, the query itself is in `sql.ts`.
export function searchNotes(filter: NoteFilter): Promise<SearchHit[]> {
  return withCerebroDb((tx) =>
    tx
      .execute<Row & { snippet: string }>(searchSelect(filter.q, narrowing(filter), SEARCH_LIMIT))
      .then((rows) => rows.map((row) => ({ ...entry(row), snippet: row.snippet }))),
  );
}

// What the filters offer: the folders and tags the person's live notes use.
export function readFacets(): Promise<{ folders: string[]; tags: string[] }> {
  return withCerebroDb((tx) =>
    tx
      .execute<{ folders: string[]; tags: string[] }>(
        sql`select coalesce(array_agg(distinct k.folder) filter (where k.folder <> ''), '{}') as folders,
                   coalesce((select array_agg(distinct t order by t) from cerebro.notes n, unnest(n.tags) t where n.deleted_at is null), '{}') as tags
              from cerebro.notes k
             where k.deleted_at is null`,
      )
      .then((rows) => rows[0]),
  );
}

// RC-11: today's diary note, or nothing when no entry was made yet; reading it creates nothing.
export function readNoteBody(title: string): Promise<string | null> {
  return withCerebroDb((tx) =>
    tx
      .execute<{ body: string }>(sql`select k.body from cerebro.notes k where k.deleted_at is null and lower(k.title) = lower(${title})`)
      .then((rows) => rows[0]?.body ?? null),
  );
}
