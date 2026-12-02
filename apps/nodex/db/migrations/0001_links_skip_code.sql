-- RC-03: a `[[…]]` inside code is no link, as in Obsidian: a ``` or ~~~ fence, a `span` or a ``span with ` in it``.
-- The code pattern below is written out in each function (and in lib/notes/note-queries.ts) because the helpers of this
-- schema are not the person's to execute, and a generated column calls these as the person. Every group is
-- non-capturing and every quantifier greedy, so one regular expression behaves the same wherever it sits.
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
                p_body,
                '```[^`]*(?:`{1,2}[^`]+)*```|~~~[^~]*(?:~{1,2}[^~]+)*~~~|``(?:[^`\n]|`(?!`))+``|`[^`\n]+`',
                ' ', 'g'),
              '\[\[([^][|#\n\r]{1,120})(?:[|#][^][\n\r]*)?\]\]', 'g') with ordinality as m(g, ord)
        ) s
       where s.target <> ''
       order by lower(s.target), s.ord
    ) x
$$;
--> statement-breakpoint
-- The body is cut into code and text; only the text has its links rewritten (RC-06), so a rename never touches code.
CREATE OR REPLACE FUNCTION cerebro.rewrite_links(p_body text, p_old text, p_new text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(
    string_agg(
      case when m.g[1] ~ '^(`|~~~)' then m.g[1]
           else regexp_replace(m.g[1], '\[\[\s*' || cerebro.regex_escape(p_old) || '\s*(?=[|#]|\]\])', '[[' || p_new, 'gi') end,
      '' order by m.ord),
    p_body)
    from regexp_matches(
      p_body,
      '(```[^`]*(?:`{1,2}[^`]+)*```|~~~[^~]*(?:~{1,2}[^~]+)*~~~|``(?:[^`\n]|`(?!`))+``|`[^`\n]+`|(?:[^`~]|~{1,2}(?!~))+|[`~])',
      'g') with ordinality as m(g, ord)
$$;
--> statement-breakpoint
-- A stored generated column keeps what the old function computed; rewriting each body that holds a backtick or a tilde (the only ones that can change) recomputes it. The version
-- trigger is off for it: this is no save, so no note gains a version.
ALTER TABLE cerebro.notes DISABLE TRIGGER notes_keep_version;
--> statement-breakpoint
UPDATE cerebro.notes SET body = body WHERE body ~ '[`~]';
--> statement-breakpoint
ALTER TABLE cerebro.notes ENABLE TRIGGER notes_keep_version;
