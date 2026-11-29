import { sql } from "drizzle-orm";

import type { NoteFilter } from "./params";

// The fragments of the index and search queries, free of the session so the database check runs the very same text.

// A folder narrows to itself and what it holds (RC-15); the empty filter narrows nothing.
export const narrowing = ({ folder, tag }: Pick<NoteFilter, "folder" | "tag">) => sql`
  and (${folder} = '' or k.folder = ${folder} or starts_with(k.folder, ${folder} || '/'))
  and (${tag} = '' or ${tag} = any(k.tags))`;

// The match is made on the folded text, but the snippet is the note's own: the fragment ts_headline picked is
// located in the folded body and the same range is cut from the original. A fold that changed the length gives no
// range, so the snippet falls back to the start of the body. Reads the CTE `q (query)` and the note as `k`.
const SNIPPET_SQL = `
  (select case when char_length(h.f) > 0 and char_length(cerebro.fold(k.body)) = char_length(k.body) and strpos(cerebro.fold(k.body), h.f) > 0
               then substr(k.body, strpos(cerebro.fold(k.body), h.f), char_length(h.f))
               else left(k.body, 160) end
     from (select replace(replace(ts_headline('simple', cerebro.fold(k.body), q.query, 'MaxFragments=1, MinWords=6, MaxWords=24, StartSel=<<~, StopSel=~>>'), '<<~', ''), '~>>', '') as f) h)`;

// A note's opening for its card in the list; the body itself never crosses.
export const LEAD = sql.raw("left(k.body, 240) as lead");

// RC-13: the same fold the `search` column was built with, so «cucuta» finds «Cúcuta».
export const searchSelect = (query: string, narrow: ReturnType<typeof narrowing>, limit: number) => sql`
  with q as (select websearch_to_tsquery('simple', cerebro.fold(${query})) as query)
  select k.id, k.title, k.folder, k.tags, k.saved_at, char_length(k.body) as size, ${LEAD}, ${sql.raw(SNIPPET_SQL)} as snippet
    from cerebro.notes k, q
   where k.deleted_at is null and k.search @@ q.query ${narrow}
   order by ts_rank(k.search, q.query) desc, k.saved_at desc
   limit ${limit}`;
