-- RC-52: a tag starts with a letter, so a PR number («#1044»), a colour («#141414») or a stray «#278-» never tags a note.
CREATE OR REPLACE FUNCTION nodex.tags_of(p_body text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(array_agg(x.tag order by x.ord), '{}'::text[])
    from (
      select distinct on (s.tag) s.tag, s.ord
        from (
          select lower(m.g[2]) as tag, m.ord
            from regexp_matches(
              regexp_replace(
                regexp_replace(
                  regexp_replace(p_body, '```.*?```', ' ', 'g'),
                  '`[^`]*`', ' ', 'g'),
                '\[\[[^][]*\]\]', ' ', 'g'),
              '(^|\s)#([A-Za-zÀ-ÖØ-öø-ɏ][0-9A-Za-zÀ-ÖØ-öø-ɏ_/-]*)', 'ng') with ordinality as m(g, ord)
        ) s
       order by s.tag, s.ord
    ) x
$$;
--> statement-breakpoint
-- Stored generated columns are computed on write: rewrite every row so `tags` and `search` follow the new rule. The
-- version trigger is off for this one statement, so the recompute is not a new version of every note.
ALTER TABLE nodex.notes DISABLE TRIGGER notes_keep_version;
--> statement-breakpoint
UPDATE nodex.notes SET body = body WHERE body LIKE '%#%';
--> statement-breakpoint
ALTER TABLE nodex.notes ENABLE TRIGGER notes_keep_version;
