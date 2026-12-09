-- Search that forgives: Spanish stems, a prefix on the last word, an OR when the AND finds nothing, typos in titles.
-- The text search configuration is a copy of `spanish` (snowball stemmer); it lives in `nodex` so it is ours to keep.
-- Words reach it already folded by `nodex.fold`, so the stems are of unaccented words and both sides agree.
CREATE TEXT SEARCH CONFIGURATION "nodex"."es" (COPY = pg_catalog.spanish);
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA "extensions";
--> statement-breakpoint
-- A generated column's expression cannot change in place: the column goes, the function is replaced, the column
-- returns with its GIN index. The table is rewritten once.
DROP INDEX "nodex"."notes_search_idx";
--> statement-breakpoint
ALTER TABLE "nodex"."notes" DROP COLUMN "search";
--> statement-breakpoint
-- Title over tags over body (RC-51): weights A, B and C. A generated column cannot read another one, so the tags are
-- derived again from the body here.
CREATE OR REPLACE FUNCTION nodex.search_of(p_title text, p_body text)
RETURNS tsvector
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select setweight(to_tsvector('nodex.es'::regconfig, nodex.fold(p_title)), 'A')
      || setweight(to_tsvector('nodex.es'::regconfig, nodex.fold(array_to_string(nodex.tags_of(p_body), ' '))), 'B')
      || setweight(to_tsvector('nodex.es'::regconfig, nodex.fold(p_body)), 'C')
$$;
--> statement-breakpoint
ALTER TABLE "nodex"."notes" ADD COLUMN "search" "tsvector" GENERATED ALWAYS AS (nodex.search_of(title, body)) STORED NOT NULL;
--> statement-breakpoint
CREATE INDEX "notes_search_idx" ON "nodex"."notes" USING gin ("search");
--> statement-breakpoint
CREATE INDEX "notes_title_trgm_idx" ON "nodex"."notes" USING gin (nodex.fold(title) extensions.gin_trgm_ops);
--> statement-breakpoint
-- The tsquery of what the person typed, built from its folded words so no character of theirs reaches tsquery syntax:
-- a word is letters and digits only. Words are stemmed and joined by AND (`p_any` false) or OR (true).
-- «"una frase"» is a phrase, `-palabra` excludes the word (under OR too), and the last word, when it stands alone and
-- has two letters or more, also matches as a prefix («avic» finds «Avícola»). Stems are re-read with `simple`, so
-- nothing is stemmed twice. A query with no word is the empty tsquery, which matches nothing.
CREATE FUNCTION nodex.search_query(p_text text, p_any boolean DEFAULT false)
RETURNS tsquery
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  with toks as (
    select m.ord,
           m.g[1] as phrase,
           coalesce(m.g[3], m.g[4]) as word,
           coalesce(m.g[2], '') = '-' as negated
      from regexp_matches(nodex.fold(p_text), '"([^"]*)"|(?:^|\s)(-?)([[:alnum:]]+)|([[:alnum:]]+)', 'g')
           with ordinality as m(g, ord)
  ),
  stemmed as (
    select t.ord, t.negated, t.word,
           case
             when t.phrase is not null then phraseto_tsquery('nodex.es'::regconfig, t.phrase)::text
             else plainto_tsquery('nodex.es'::regconfig, t.word)::text
           end as stem,
           (t.phrase is null and not t.negated and char_length(t.word) >= 2 and t.ord = (select max(x.ord) from toks x)) as prefixed
      from toks t
  ),
  terms as (
    select s.ord, s.negated,
           case
             when s.prefixed and s.stem <> '' then '(' || s.stem || ' | ''' || s.word || ''':*)'
             when s.prefixed then '(''' || s.word || ''':*)'
             when s.stem <> '' then '(' || s.stem || ')'
           end as t
      from stemmed s
  ),
  joined as (
    select (select string_agg(x.t, case when p_any then ' | ' else ' & ' end order by x.ord) from terms x where not x.negated and x.t is not null) as pos,
           (select string_agg('!' || x.t, ' & ' order by x.ord) from terms x where x.negated and x.t is not null) as neg
  )
  select coalesce(
    to_tsquery('simple'::regconfig, nullif(concat_ws(' & ', '(' || j.pos || ')', j.neg), '')),
    ''::tsquery)
    from joined j
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.search_query(text, boolean) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.search_query(text, boolean) TO "authenticated";
