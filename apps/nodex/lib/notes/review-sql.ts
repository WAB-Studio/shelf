// RC-60, RC-61: the five reads behind «Cambios» and «Por revisar», as statements free of the session so check-db drives them
// as a person. Each answers only what the policies of the person running it let through.
import { sql } from "drizzle-orm";

import { REVIEW_LIMIT } from "./review";

// The diary lives in «Hoy»: neither a review nor «Cambios» asks about it.
const notDiary = (alias: "k" | "n" | "o") => sql.raw(`${alias}.folder <> 'Diario' and ${alias}.folder not like 'Diario/%'`);
// A body past this is cut before the diff, so one huge note never weighs a whole page.
const BODY_CUT = 30_000;
export const CHANGES_DAYS = 14;
export const CHANGES_LIMIT = 40;
// The state notes whose line ages are read at once: each brings its versions.
export const STATE_CANDIDATES = 8;

export type ChangeRow = { note_id: string; title: string; folder: string; version: number; saved_at: string; body: string; prev_body: string | null };
export type HintRow = { id: string; title: string; other_id: string; other_title: string; touched: string };
export type StateRow = { id: string; title: string; body: string; saved_at: string; versions: { body: string; savedAt: string }[] };
export type ReplacedRow = { id: string; title: string; replaced_id: string; replaced_title: string; by_id: string; by_title: string; touched: string };
export type PendingRow = { id: string; title: string; folder: string; targets: string[]; touched: string };

// The versions Claude saved lately, the note's own current one included, each with the version before it.
export const changesSql = () => sql`
  with v as (
        select k.id as note_id, k.title, k.folder, k.version, k.saved_at, left(k.body, ${BODY_CUT}) as body
          from nodex.notes k
         where k.deleted_at is null and ${notDiary("k")} and k.saved_from = 'claude' and k.saved_at >= now() - ${`${CHANGES_DAYS} days`}::interval
        union all
        select k.id, k.title, k.folder, b.version, b.saved_at, left(b.body, ${BODY_CUT})
          from nodex.note_versions b join nodex.notes k on k.id = b.note_id
         where k.deleted_at is null and ${notDiary("k")} and b.saved_from = 'claude' and b.saved_at >= now() - ${`${CHANGES_DAYS} days`}::interval)
  select v.*, p.body as prev_body
    from (select * from v order by saved_at desc limit ${CHANGES_LIMIT}) v
    left join lateral (select left(pv.body, ${BODY_CUT}) as body from nodex.note_versions pv where pv.note_id = v.note_id and pv.version = v.version - 1) p on true
   order by v.saved_at desc`;

// Pairs the person has not answered. The newer note of a pair stands first, so «la reemplaza» reads the way it is meant.
export const hintsSql = () => sql`
  select * from (
    select distinct on (least(h.note_id, h.other_id), greatest(h.note_id, h.other_id))
           n.id, n.title, o.id as other_id, o.title as other_title, greatest(n.saved_at, o.saved_at) as touched
      from nodex.topic_hints h
      join nodex.notes n on n.id = h.note_id and n.deleted_at is null
      join nodex.notes o on o.id = h.other_id and o.deleted_at is null
     where h.dismissed_at is null and ${notDiary("n")} and ${notDiary("o")}
       and not (nodex.lower_all(n.link_targets) @> array[lower(o.title)])
       and not (nodex.lower_all(o.link_targets) @> array[lower(n.title)])
       and not exists (select 1 from nodex.replacements r where (r.note_id = n.id and r.replaces_id = o.id) or (r.note_id = o.id and r.replaces_id = n.id))
     order by least(h.note_id, h.other_id), greatest(h.note_id, h.other_id), n.saved_at desc) pairs
  order by touched desc limit ${REVIEW_LIMIT}`;

// The notes whose title may name a state, with the versions that date their lines (the same read `read_note` makes).
export const statesSql = () => sql`
  select k.id, k.title, k.body, k.saved_at,
         coalesce((select jsonb_agg(jsonb_build_object('body', v.body, 'savedAt', v.saved_at) order by v.version)
                     from (select b.version, b.body, b.saved_at, sum(char_length(b.body)) over (order by b.version desc) as total
                             from nodex.note_versions b where b.note_id = k.id order by b.version desc limit 200) v
                    where v.total <= 1500000), '[]'::jsonb) as versions
    from nodex.notes k
   where k.deleted_at is null and ${notDiary("k")} and k.title ~* '(pendiente|estado|plan|decision)'
   order by k.saved_at desc limit ${STATE_CANDIDATES}`;

// Live notes that link a note someone replaced, and the note that replaced it.
export const replacedSql = () => sql`
  select * from (
    select distinct on (k.id, r.id) k.id, k.title, r.id as replaced_id, r.title as replaced_title, nw.id as by_id, nw.title as by_title, k.saved_at as touched
      from nodex.notes k
      join nodex.notes r on r.deleted_at is null and r.id <> k.id and nodex.lower_all(k.link_targets) @> array[lower(r.title)]
      join nodex.replacements rp on rp.replaces_id = r.id
      join nodex.notes nw on nw.id = rp.note_id and nw.deleted_at is null and nw.id <> k.id
     where k.deleted_at is null and ${notDiary("k")}
       and not exists (select 1 from nodex.replacements x where x.note_id = k.id and x.replaces_id = r.id)
     order by k.id, r.id, nw.saved_at desc) found
  order by touched desc limit ${REVIEW_LIMIT}`;

// [[Links]] to a title no live note has.
export const pendingSql = () => sql`
  select k.id, k.title, k.folder, array_agg(distinct t order by t) as targets, k.saved_at as touched
    from nodex.notes k cross join lateral unnest(k.link_targets) t
   where k.deleted_at is null and ${notDiary("k")}
     and not exists (select 1 from nodex.notes m where m.deleted_at is null and lower(m.title) = lower(t))
   group by k.id order by k.saved_at desc limit ${REVIEW_LIMIT}`;
