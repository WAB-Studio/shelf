import { sql } from "drizzle-orm";

import type { NoteFilter } from "./params";

// The fragments of the index and search queries, free of the session so the database check runs the very same text.

// RC-66: the folders the live notes use and each tag with the notes that carry it, most used first.
export const facetsSql = () => sql`
  select coalesce(array_agg(distinct k.folder) filter (where k.folder <> ''), '{}') as folders,
         coalesce((select jsonb_agg(jsonb_build_object('tag', c.t, 'count', c.n) order by c.n desc, c.t)
                     from (select t, count(*)::int as n from nodex.notes n, unnest(n.tags) t where n.deleted_at is null group by t) c), '[]'::jsonb) as tags
    from nodex.notes k
   where k.deleted_at is null`;

// A folder narrows to itself and what it holds (RC-15); the empty filter narrows nothing.
export const narrowing = ({ folder, tag }: Pick<NoteFilter, "folder" | "tag">) => sql`
  and (${folder} = '' or k.folder = ${folder} or starts_with(k.folder, ${folder} || '/'))
  and (${tag} = '' or ${tag} = any(k.tags))`;

// The match is made on the folded text, but the snippet is the note's own: the fragment ts_headline picked is
// located in the folded body and the same range is cut from the original. A fold that changed the length gives no
// range, so the snippet falls back to the start of the body. `snippet_marked` is the folded fragment with its hits
// between `<<~` and `~>>` and `snippet_at` where it begins in the body (null and 0 on the fallback), so the page can
// draw the hit and the ellipsis. Reads the CTE `q (query)` and the note as `k`; `SNIPPET_FROM` is the lateral they read.
const SNIPPET_FROM = `
  lateral (select s.folded, s.marked, replace(replace(s.marked, '<<~', ''), '~>>', '') as f
             from (select nodex.fold(k.body) as folded,
                          ts_headline('nodex.es'::regconfig, nodex.fold(k.body), q.query, 'MaxFragments=1, MinWords=6, MaxWords=24, StartSel=<<~, StopSel=~>>') as marked) s) sn`;
const LOCATED = "char_length(sn.f) > 0 and char_length(sn.folded) = char_length(k.body) and strpos(sn.folded, sn.f) > 0";
const SNIPPET_SQL = `case when ${LOCATED} then substr(k.body, strpos(sn.folded, sn.f), char_length(sn.f)) else left(k.body, 160) end as snippet,
       case when ${LOCATED} then sn.marked end as snippet_marked,
       case when ${LOCATED} then strpos(sn.folded, sn.f) - 1 else 0 end as snippet_at`;

// A note's opening for its card in the list; the body itself never crosses.
export const LEAD = sql.raw("left(k.body, 240) as lead");

// A note's place among the notes that replace one another (RC-53), computed in the statement that lists it.
export const VIGENCIA = sql.raw("nodex.vigencia_of(k.id) as vigencia");

// RC-51, in one round trip: the AND of the stemmed words (the last as a prefix); the OR of them only when the AND found
// nothing; and, while the text hits are fewer than the limit, titles a typo away (trigram similarity of the folded
// title, `%` at pg_trgm's default 0.3 so the GIN index answers it) after them. Text hits rank by cover density, the
// title over the tags over the body; a note is never listed twice. The `search` column and `nodex.search_query` fold
// the same way, so «cucuta» finds «Cúcuta». A note a live one replaced (RC-54) comes after
// the notes nobody replaced: listed, never dropped.
export const searchSelect = (query: string, narrow: ReturnType<typeof narrowing>, limit: number) => sql`
  with q as (
    select nodex.search_query(${query}, false) as strict, nodex.search_query(${query}, true) as query, nodex.fold(${query}) as folded
  ),
  strict_hits as materialized (
    select k.id, ts_rank_cd(k.search, q.strict) as rank, 1 as tier
      from nodex.notes k, q
     where k.deleted_at is null and k.search @@ q.strict ${narrow}
     order by rank desc, k.saved_at desc
     limit ${limit}
  ),
  loose_hits as (
    select k.id, ts_rank_cd(k.search, q.query) as rank, 2 as tier
      from nodex.notes k, q
     where not exists (select 1 from strict_hits) and k.deleted_at is null and k.search @@ q.query ${narrow}
     order by rank desc, k.saved_at desc
     limit ${limit}
  ),
  text_hits as materialized (
    select * from strict_hits union all select * from loose_hits
  ),
  typo_hits as (
    select k.id, extensions.similarity(nodex.fold(k.title), q.folded) as rank, 3 as tier
      from nodex.notes k, q
     where (select count(*) from text_hits) < ${limit}
       and char_length(q.folded) >= 3
       and k.deleted_at is null and nodex.fold(k.title) operator(extensions.%) q.folded
       and k.id not in (select id from text_hits) ${narrow}
     order by rank desc, k.saved_at desc
     limit ${limit}
  )
  select k.id, k.title, k.folder, k.tags, k.saved_at, char_length(k.body) as size, ${LEAD}, ${VIGENCIA}, ${sql.raw(SNIPPET_SQL)}
    from (select * from text_hits union all select * from typo_hits) h
    join nodex.notes k on k.id = h.id, q, lateral (select nodex.vigencia_of(k.id) as v) g, ${sql.raw(SNIPPET_FROM)}
   order by (g.v ? 'replacedBy'), h.tier, h.rank desc, k.saved_at desc
   limit ${limit}`;
