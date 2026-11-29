-- RC-03: a `[[…]]` inside a fenced block or an inline code span is not a link, as in Obsidian. Code is cut out
-- first, the way `tags_of` does it.
CREATE OR REPLACE FUNCTION cerebro.link_targets_of(p_body text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(array_agg(x.target order by x.ord), '{}'::text[])
    from (
      select distinct on (lower(s.target)) s.target, s.ord
        from (
          select btrim(m.g[1]) as target, m.ord
            from regexp_matches(
              regexp_replace(
                regexp_replace(p_body, '```.*?```', ' ', 'g'),
                '`[^`\n]*`', ' ', 'g'),
              '\[\[([^][|#\n\r]{1,120})(?:[|#][^][\n\r]*)?\]\]', 'g') with ordinality as m(g, ord)
        ) s
       where s.target <> ''
       order by lower(s.target), s.ord
    ) x
$$;
--> statement-breakpoint
-- A stored generated column keeps what the old function computed; rewriting each row recomputes it. The version
-- trigger is off for it: this is no save, so no note gains a version.
ALTER TABLE cerebro.notes DISABLE TRIGGER notes_keep_version;
--> statement-breakpoint
UPDATE cerebro.notes SET body = body;
--> statement-breakpoint
ALTER TABLE cerebro.notes ENABLE TRIGGER notes_keep_version;
