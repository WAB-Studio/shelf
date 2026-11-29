import "server-only";

import { sql } from "drizzle-orm";

import { withCerebroDb } from "@/lib/session";
import { SEARCH_LIMIT, type NoteFilter } from "./params";

export type IndexEntry = { id: string; title: string; folder: string; tags: string[]; savedAt: Date; size: number };
export type SearchHit = IndexEntry & { snippet: string };

type Narrow = Pick<NoteFilter, "folder" | "tag">;
type Row = { id: string; title: string; folder: string; tags: string[]; saved_at: Date | string; size: number };

// A folder narrows to itself and what it holds (RC-15); the empty filter narrows nothing.
const narrowing = ({ folder, tag }: Narrow) => sql`
  and (${folder} = '' or k.folder = ${folder} or starts_with(k.folder, ${folder} || '/'))
  and (${tag} = '' or ${tag} = any(k.tags))`;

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

// The match is made on the folded text, but the snippet is the note's own: the fragment ts_headline picked is
// located in the folded body and the same range is cut from the original. A fold that changed the length gives no
// range, so the snippet falls back to the start of the body.
export const SNIPPET_SQL = `
  (select case when char_length(h.f) > 0 and char_length(cerebro.fold(k.body)) = char_length(k.body) and strpos(cerebro.fold(k.body), h.f) > 0
               then substr(k.body, strpos(cerebro.fold(k.body), h.f), char_length(h.f))
               else left(k.body, 160) end
     from (select replace(replace(ts_headline('simple', cerebro.fold(k.body), q.query, 'MaxFragments=1, MinWords=6, MaxWords=24, StartSel=<<~, StopSel=~>>'), '<<~', ''), '~>>', '') as f) h)`;

// RC-13: the same fold the `search` column was built with, so «cucuta» finds «Cúcuta».
export function searchNotes(filter: NoteFilter): Promise<SearchHit[]> {
  return withCerebroDb((tx) =>
    tx
      .execute<Row & { snippet: string }>(
        sql`with q as (select websearch_to_tsquery('simple', cerebro.fold(${filter.q})) as query)
            select k.id, k.title, k.folder, k.tags, k.saved_at, char_length(k.body) as size,
                   ${sql.raw(SNIPPET_SQL)} as snippet
              from cerebro.notes k, q
             where k.deleted_at is null and k.search @@ q.query ${narrowing(filter)}
             order by ts_rank(k.search, q.query) desc, k.saved_at desc
             limit ${SEARCH_LIMIT}`,
      )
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
