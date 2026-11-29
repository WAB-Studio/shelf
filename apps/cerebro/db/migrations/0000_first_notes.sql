-- RC-01 to RC-13, RC-16, RC-26, RNC-01, RNC-02, hand-written around what drizzle-kit emitted: it diffs neither a
-- schema, a function, a grant nor an extension. The helper functions come first because `notes` generates
-- three columns through them.
CREATE SCHEMA "cerebro";
--> statement-breakpoint
REVOKE ALL ON SCHEMA "cerebro" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
GRANT USAGE ON SCHEMA "cerebro" TO "authenticated";
--> statement-breakpoint
-- A belt for tables: each CREATE TABLE below still revokes explicitly. Functions need the per-function REVOKEs at the
-- end, because a per-schema default cannot take away the PUBLIC EXECUTE every function is born with.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA "cerebro"
  REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
--> statement-breakpoint
-- HomeFund created it first on every database that has both; on a fresh one this does.
CREATE SCHEMA IF NOT EXISTS "private";
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
--> statement-breakpoint
-- `unaccent` is STABLE (it reads a dictionary), so a generated column cannot call it. Pinned to the dictionary
-- by schema-qualified name, the answer cannot change under it; that is what makes the wrapper honest.
CREATE FUNCTION cerebro.fold(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select lower(public.unaccent('public.unaccent'::regdictionary, p_text))
$$;
--> statement-breakpoint
-- Every `[[Título]]`, `[[Título|texto]]` and `[[Título#Sección]]` target, trimmed, in order of first appearance,
-- one per title ignoring case (RC-03).
CREATE FUNCTION cerebro.link_targets_of(p_body text)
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
            from regexp_matches(p_body, '\[\[([^][|#\n\r]{1,120})(?:[|#][^][\n\r]*)?\]\]', 'g') with ordinality as m(g, ord)
        ) s
       where s.target <> ''
       order by lower(s.target), s.ord
    ) x
$$;
--> statement-breakpoint
-- `#etiqueta` after a space or at a line's start, lowercased, once each (RC-05). Code and links are cut out
-- first, so neither a `#` in code nor a link's `#Sección` tags the note.
CREATE FUNCTION cerebro.tags_of(p_body text)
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
              '(^|\s)#([0-9A-Za-zÀ-ÖØ-öø-ɏ_/-]+)', 'ng') with ordinality as m(g, ord)
        ) s
       order by s.tag, s.ord
    ) x
$$;
--> statement-breakpoint
-- Title over body (RC-13): weight A and B, accent and case folded, no stemming, so «cucuta» finds «Cúcuta».
CREATE FUNCTION cerebro.search_of(p_title text, p_body text)
RETURNS tsvector
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select setweight(to_tsvector('simple'::regconfig, cerebro.fold(p_title)), 'A')
      || setweight(to_tsvector('simple'::regconfig, cerebro.fold(p_body)), 'B')
$$;
--> statement-breakpoint
-- Lets a GIN index answer «which notes link to this title», whatever case the body wrote it in.
CREATE FUNCTION cerebro.lower_all(p_values text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(array_agg(lower(v)), '{}'::text[]) from unnest(p_values) as v
$$;
--> statement-breakpoint
CREATE FUNCTION cerebro.regex_escape(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select regexp_replace(p_text, '([][{}()*+?.\\^$|])', '\\\1', 'g')
$$;
--> statement-breakpoint
CREATE FUNCTION cerebro.luhn_valid(p_digits text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(sum(case when d.pos % 2 = 0 then (d.digit * 2) / 10 + (d.digit * 2) % 10 else d.digit end), 0) % 10 = 0
    from (
      select g as pos, substr(reverse(p_digits), g, 1)::integer as digit
        from generate_series(1, char_length(p_digits)) g
    ) d
$$;
--> statement-breakpoint
-- The first line holding a card number, or null (RC-26): split each run of digits on single spaces or dashes into
-- groups, and refuse a span of whole consecutive groups of 13 to 19 digits in all that passes Luhn; a bare run is
-- tested only as itself, so a 20-digit serial is never refused and a short group before a card hides nothing.
CREATE FUNCTION cerebro.card_line(p_text text)
RETURNS integer
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select min(l.n)::integer
    from regexp_split_to_table(p_text, E'\n') with ordinality as l(line, n)
   cross join lateral regexp_matches(l.line, '[0-9]+(?:[ -][0-9]+)*', 'g') as m(g)
   cross join lateral (
     select array_agg(q.x order by q.o) as groups from regexp_split_to_table(m.g[1], '[ -]') with ordinality as q(x, o)
   ) r
   cross join lateral generate_series(1, cardinality(r.groups)) as a(i)
   cross join lateral generate_series(a.i, cardinality(r.groups)) as b(j)
   cross join lateral (select array_to_string(r.groups[a.i:b.j], '') as digits) d
   where char_length(d.digits) between 13 and 19 and cerebro.luhn_valid(d.digits)
$$;
--> statement-breakpoint
-- What a save refuses before it touches a row. The Zod schema refuses the same on the form (RC-26); this is the
-- last line. A message is a code, a detail says where, never what.
CREATE FUNCTION cerebro.check_save(p_title text, p_body text, p_from text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
declare
  v_line integer;
begin
  if p_from is null or p_from not in ('web', 'claude') then
    raise exception 'invalid_source';
  end if;
  if char_length(p_body) > 100000 then
    raise exception 'body_too_long' using detail = format('exceeds by %s characters', char_length(p_body) - 100000);
  end if;
  v_line := cerebro.card_line(p_title);
  if v_line is not null then
    raise exception 'secret_refused' using detail = format('title line %s: card_number', v_line);
  end if;
  v_line := cerebro.card_line(p_body);
  if v_line is not null then
    raise exception 'secret_refused' using detail = format('body line %s: card_number', v_line);
  end if;
end
$$;
--> statement-breakpoint
CREATE FUNCTION cerebro.person()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  return v_owner;
end
$$;
--> statement-breakpoint
CREATE TABLE "cerebro"."allowed_emails" (
	"email" text PRIMARY KEY NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allowed_emails_email_shape" CHECK ("cerebro"."allowed_emails"."email" = lower(btrim("cerebro"."allowed_emails"."email")) and position('@' in "cerebro"."allowed_emails"."email") > 1)
);
--> statement-breakpoint
ALTER TABLE "cerebro"."allowed_emails" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hash" text NOT NULL,
	"client_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "keys_hash_unique" UNIQUE("hash"),
	CONSTRAINT "keys_name_length" CHECK (char_length("cerebro"."keys"."name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "cerebro"."keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."map_layout" (
	"owner_user_id" uuid PRIMARY KEY NOT NULL,
	"positions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cerebro"."map_layout" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."note_versions" (
	"note_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"folder" text NOT NULL,
	"body" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	"saved_from" text NOT NULL,
	CONSTRAINT "note_versions_note_id_version_pk" PRIMARY KEY("note_id","version"),
	CONSTRAINT "note_versions_saved_from_known" CHECK ("cerebro"."note_versions"."saved_from" in ('web', 'claude'))
);
--> statement-breakpoint
ALTER TABLE "cerebro"."note_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"folder" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"saved_from" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"link_targets" text[] GENERATED ALWAYS AS (cerebro.link_targets_of(body)) STORED NOT NULL,
	"tags" text[] GENERATED ALWAYS AS (cerebro.tags_of(body)) STORED NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (cerebro.search_of(title, body)) STORED NOT NULL,
	CONSTRAINT "notes_title_shape" CHECK (char_length("cerebro"."notes"."title") between 1 and 120 and translate("cerebro"."notes"."title", '\/:*?"<>|#^[]', '') = "cerebro"."notes"."title" and left("cerebro"."notes"."title", 1) <> '.' and "cerebro"."notes"."title" = btrim("cerebro"."notes"."title")),
	CONSTRAINT "notes_folder_shape" CHECK ("cerebro"."notes"."folder" = '' or ("cerebro"."notes"."folder" ~ '^[^/.][^/]{0,119}(/[^/.][^/]{0,119}){0,2}$' and translate("cerebro"."notes"."folder", '\:*?"<>|#^[]', '') = "cerebro"."notes"."folder")),
	CONSTRAINT "notes_body_length" CHECK (char_length("cerebro"."notes"."body") <= 100000),
	CONSTRAINT "notes_saved_from_known" CHECK ("cerebro"."notes"."saved_from" in ('web', 'claude')),
	CONSTRAINT "notes_version_positive" CHECK ("cerebro"."notes"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "cerebro"."notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."oauth_calls" (
	"bucket" text NOT NULL,
	"source" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "oauth_calls_bucket_source_window_start_pk" PRIMARY KEY("bucket","source","window_start"),
	CONSTRAINT "oauth_calls_bucket_known" CHECK ("cerebro"."oauth_calls"."bucket" in ('register'))
);
--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_calls" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."oauth_clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_name" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_clients_name_length" CHECK (char_length("cerebro"."oauth_clients"."client_name") between 1 and 80),
	CONSTRAINT "oauth_clients_redirect_uris_count" CHECK (cardinality("cerebro"."oauth_clients"."redirect_uris") between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_clients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cerebro"."oauth_codes" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"code_challenge" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"redeemed_at" timestamp with time zone,
	"key_id" uuid
);
--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cerebro"."keys" ADD CONSTRAINT "keys_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."keys" ADD CONSTRAINT "keys_client_id_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "cerebro"."oauth_clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."map_layout" ADD CONSTRAINT "map_layout_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."note_versions" ADD CONSTRAINT "note_versions_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "cerebro"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."note_versions" ADD CONSTRAINT "note_versions_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."notes" ADD CONSTRAINT "notes_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_codes" ADD CONSTRAINT "oauth_codes_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_codes" ADD CONSTRAINT "oauth_codes_client_id_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "cerebro"."oauth_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cerebro"."oauth_codes" ADD CONSTRAINT "oauth_codes_key_id_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "cerebro"."keys"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "keys_owner_user_id_idx" ON "cerebro"."keys" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "keys_client_id_idx" ON "cerebro"."keys" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "note_versions_owner_user_id_idx" ON "cerebro"."note_versions" USING btree ("owner_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notes_owner_title_unique" ON "cerebro"."notes" USING btree ("owner_user_id",lower("title")) WHERE "cerebro"."notes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "notes_owner_folder_idx" ON "cerebro"."notes" USING btree ("owner_user_id","folder");--> statement-breakpoint
CREATE INDEX "notes_link_targets_idx" ON "cerebro"."notes" USING gin (cerebro.lower_all(link_targets));--> statement-breakpoint
CREATE INDEX "notes_tags_idx" ON "cerebro"."notes" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "notes_search_idx" ON "cerebro"."notes" USING gin ("search");--> statement-breakpoint
CREATE INDEX "oauth_codes_owner_user_id_idx" ON "cerebro"."oauth_codes" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "oauth_codes_client_id_idx" ON "cerebro"."oauth_codes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_codes_key_id_idx" ON "cerebro"."oauth_codes" USING btree ("key_id");--> statement-breakpoint
CREATE POLICY "keys_select_self" ON "cerebro"."keys" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "cerebro"."keys"."owner_user_id");--> statement-breakpoint
CREATE POLICY "map_layout_select_self" ON "cerebro"."map_layout" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "cerebro"."map_layout"."owner_user_id");--> statement-breakpoint
CREATE POLICY "map_layout_insert_self" ON "cerebro"."map_layout" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "cerebro"."map_layout"."owner_user_id");--> statement-breakpoint
CREATE POLICY "map_layout_update_self" ON "cerebro"."map_layout" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.uid()) = "cerebro"."map_layout"."owner_user_id") WITH CHECK ((select auth.uid()) = "cerebro"."map_layout"."owner_user_id");--> statement-breakpoint
CREATE POLICY "note_versions_select_self" ON "cerebro"."note_versions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "cerebro"."note_versions"."owner_user_id");--> statement-breakpoint
CREATE POLICY "notes_select_self" ON "cerebro"."notes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "cerebro"."notes"."owner_user_id");--> statement-breakpoint
CREATE POLICY "oauth_codes_insert" ON "cerebro"."oauth_codes" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "cerebro"."oauth_codes"."owner_user_id");
-- Hand-written grants (RNC-01). Every table is closed first; the person then reads their own rows through the
-- policies above and writes none of them: every write to a note goes through a definer function below.
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."allowed_emails" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."notes" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."note_versions" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."map_layout" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."keys" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."oauth_clients" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."oauth_codes" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON TABLE "cerebro"."oauth_calls" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
GRANT SELECT ON TABLE "cerebro"."notes" TO "authenticated";
--> statement-breakpoint
GRANT SELECT ON TABLE "cerebro"."note_versions" TO "authenticated";
--> statement-breakpoint
-- The browser writes the layout itself; it holds a note-id map and nothing secret.
GRANT SELECT, INSERT, UPDATE ON TABLE "cerebro"."map_layout" TO "authenticated";
--> statement-breakpoint
-- `hash` is in no column list: nobody reads a fingerprint back.
GRANT SELECT (id, owner_user_id, name, client_id, created_at, last_used_at, revoked_at) ON TABLE "cerebro"."keys" TO "authenticated";
--> statement-breakpoint
-- The consent inserts a code as the signed-in person (policy `oauth_codes_insert`), naming these columns alone.
GRANT INSERT (owner_user_id, client_id, code_hash, code_challenge, redirect_uri) ON TABLE "cerebro"."oauth_codes" TO "authenticated";
--> statement-breakpoint
CREATE TYPE "cerebro"."note_result" AS (
  status text,
  id uuid,
  version integer,
  title text,
  folder text,
  body text,
  saved_at timestamptz,
  saved_from text,
  changed integer,
  other_id uuid
);
--> statement-breakpoint
CREATE FUNCTION cerebro.note_result_of(p_status text, p_note cerebro.notes, p_changed integer DEFAULT NULL, p_other uuid DEFAULT NULL)
RETURNS cerebro.note_result
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  select row(p_status, p_note.id, p_note.version, p_note.title, p_note.folder, p_note.body, p_note.saved_at, p_note.saved_from, p_changed, p_other)::cerebro.note_result
$$;
--> statement-breakpoint
-- Creates a note (`p_id` null) or replaces one whole (RC-07, RC-09). The version it replaces goes to the history in
-- the same transaction. A base that is no longer current answers `conflict` and the current version, and writes
-- nothing. A new note whose title another live note holds raises 23505 on `notes_owner_title_unique`; a different
-- title on an existing note raises `title_changed`.
CREATE FUNCTION cerebro.save_note(p_id uuid, p_base_version integer, p_title text, p_folder text, p_body text, p_from text)
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := cerebro.person();
  v_note cerebro.notes;
begin
  perform cerebro.check_save(p_title, p_body, p_from);
  if p_id is null then
    insert into cerebro.notes (owner_user_id, title, folder, body, saved_from)
    values (v_owner, p_title, coalesce(p_folder, ''), coalesce(p_body, ''), p_from)
    returning * into v_note;
    return cerebro.note_result_of('created', v_note);
  end if;
  if p_base_version is null then
    raise exception 'base_version_required';
  end if;
  select * into v_note from cerebro.notes k where k.id = p_id and k.owner_user_id = v_owner for update;
  if not found then
    raise exception 'note_not_found';
  end if;
  if v_note.deleted_at is not null then
    raise exception 'note_trashed';
  end if;
  if v_note.version <> p_base_version then
    return cerebro.note_result_of('conflict', v_note);
  end if;
  -- A title change must rewrite the links to it (RC-06), and only `rename_note` does.
  if p_title <> v_note.title then
    raise exception 'title_changed';
  end if;
  insert into cerebro.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
  values (v_note.id, v_note.version, v_note.owner_user_id, v_note.title, v_note.folder, v_note.body, v_note.saved_at, v_note.saved_from);
  update cerebro.notes k
     set title = p_title, folder = coalesce(p_folder, ''), body = coalesce(p_body, ''),
         version = v_note.version + 1, saved_at = pg_catalog.now(), saved_from = p_from
   where k.id = v_note.id
  returning * into v_note;
  return cerebro.note_result_of('saved', v_note);
end
$$;
--> statement-breakpoint
-- Adds `p_line` at the end of the note titled `p_title`, creating it in `p_folder` when there is none (RC-12, RC-23).
-- No base version: the row is locked, read at its latest version and written in this one call, so two entries at
-- once both land, in the order they committed. A first entry racing another's creation retries as an append.
CREATE FUNCTION cerebro.append_to_note(p_title text, p_line text, p_from text, p_folder text DEFAULT '')
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := cerebro.person();
  v_note cerebro.notes;
  v_body text;
begin
  if p_line is null or btrim(p_line) = '' then
    raise exception 'empty_line';
  end if;
  perform cerebro.check_save(p_title, p_line, p_from);
  loop
    select * into v_note from cerebro.notes k
     where k.owner_user_id = v_owner and lower(k.title) = lower(p_title) and k.deleted_at is null
       for update;
    if found then
      v_body := v_note.body
        || case when v_note.body = '' or right(v_note.body, 1) = E'\n' then '' else E'\n' end
        || p_line;
      perform cerebro.check_save(v_note.title, v_body, p_from);
      insert into cerebro.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
      values (v_note.id, v_note.version, v_note.owner_user_id, v_note.title, v_note.folder, v_note.body, v_note.saved_at, v_note.saved_from);
      update cerebro.notes k
         set body = v_body, version = v_note.version + 1, saved_at = pg_catalog.now(), saved_from = p_from
       where k.id = v_note.id
      returning * into v_note;
      return cerebro.note_result_of('appended', v_note);
    end if;
    insert into cerebro.notes (owner_user_id, title, folder, body, saved_from)
    values (v_owner, p_title, coalesce(p_folder, ''), p_line, p_from)
    on conflict (owner_user_id, lower(title)) where deleted_at is null do nothing
    returning * into v_note;
    if found then
      return cerebro.note_result_of('created', v_note);
    end if;
  end loop;
end
$$;
--> statement-breakpoint
-- Replaces one exact passage (RC-22). Zero or several occurrences write nothing and answer their count in `changed`.
CREATE FUNCTION cerebro.replace_once(p_id uuid, p_old text, p_new text, p_from text)
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := cerebro.person();
  v_note cerebro.notes;
  v_count integer;
  v_from integer;
  v_at integer;
  v_body text;
begin
  if p_old is null or p_old = '' then
    raise exception 'empty_passage';
  end if;
  select * into v_note from cerebro.notes k where k.id = p_id and k.owner_user_id = v_owner for update;
  if not found then
    raise exception 'note_not_found';
  end if;
  if v_note.deleted_at is not null then
    raise exception 'note_trashed';
  end if;
  -- Overlapping occurrences count: «aa» occurs twice in «aaa».
  v_count := 0;
  v_from := 1;
  loop
    v_at := strpos(substr(v_note.body, v_from), p_old);
    exit when v_at = 0;
    v_count := v_count + 1;
    v_from := v_from + v_at;
  end loop;
  if v_count = 0 then
    return cerebro.note_result_of('no_match', v_note, 0);
  elsif v_count > 1 then
    return cerebro.note_result_of('many_matches', v_note, v_count);
  end if;
  v_body := replace(v_note.body, p_old, coalesce(p_new, ''));
  perform cerebro.check_save(v_note.title, v_body, p_from);
  insert into cerebro.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
  values (v_note.id, v_note.version, v_note.owner_user_id, v_note.title, v_note.folder, v_note.body, v_note.saved_at, v_note.saved_from);
  update cerebro.notes k
     set body = v_body, version = v_note.version + 1, saved_at = pg_catalog.now(), saved_from = p_from
   where k.id = v_note.id
  returning * into v_note;
  return cerebro.note_result_of('replaced', v_note, 1);
end
$$;
--> statement-breakpoint
-- `[[old]]`, `[[old|texto]]` and `[[old#Sección]]` become `[[new…]]`, ignoring case and the spaces inside the brackets.
CREATE FUNCTION cerebro.rewrite_links(p_body text, p_old text, p_new text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select regexp_replace(p_body, '\[\[\s*' || cerebro.regex_escape(p_old) || '\s*(?=[|#]|\]\])', '[[' || p_new, 'gi')
$$;
--> statement-breakpoint
-- Renames a note and rewrites `[[old]]`, `[[old|texto]]` and `[[old#Sección]]` in the person's other live notes in
-- the same transaction (RC-06). Each rewritten note keeps its replaced version. `changed` is how many it rewrote.
CREATE FUNCTION cerebro.rename_note(p_id uuid, p_base_version integer, p_new_title text, p_from text DEFAULT 'web')
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := cerebro.person();
  v_note cerebro.notes;
  v_old text;
  v_changed integer;
begin
  perform cerebro.check_save(p_new_title, '', p_from);
  if p_base_version is null then
    raise exception 'base_version_required';
  end if;
  select * into v_note from cerebro.notes k where k.id = p_id and k.owner_user_id = v_owner for update;
  if not found then
    raise exception 'note_not_found';
  end if;
  if v_note.deleted_at is not null then
    raise exception 'note_trashed';
  end if;
  if v_note.version <> p_base_version then
    return cerebro.note_result_of('conflict', v_note);
  end if;
  v_old := v_note.title;
  if exists (
    select 1 from cerebro.notes k
     where k.owner_user_id = v_owner and k.id <> v_note.id and k.deleted_at is null
       and cerebro.lower_all(k.link_targets) @> array[lower(v_old)]
       and char_length(cerebro.rewrite_links(k.body, v_old, p_new_title)) > 100000
  ) then
    raise exception 'body_too_long' using detail = 'a note that links here would pass 100000 characters';
  end if;
  insert into cerebro.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
  values (v_note.id, v_note.version, v_note.owner_user_id, v_note.title, v_note.folder, v_note.body, v_note.saved_at, v_note.saved_from);
  update cerebro.notes k
     set title = p_new_title, version = v_note.version + 1, saved_at = pg_catalog.now(), saved_from = p_from
   where k.id = v_note.id
  returning * into v_note;
  with targets as (
    select k.* from cerebro.notes k
     where k.owner_user_id = v_owner and k.id <> v_note.id and k.deleted_at is null
       and cerebro.lower_all(k.link_targets) @> array[lower(v_old)]
       for update
  ),
  kept as (
    insert into cerebro.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
    select t.id, t.version, t.owner_user_id, t.title, t.folder, t.body, t.saved_at, t.saved_from from targets t
  ),
  rewritten as (
    update cerebro.notes k
       set body = cerebro.rewrite_links(t.body, v_old, p_new_title),
           version = t.version + 1, saved_at = pg_catalog.now(), saved_from = p_from
      from targets t
     where k.id = t.id
    returning k.id
  )
  select count(*) into v_changed from rewritten;
  return cerebro.note_result_of('renamed', v_note, v_changed);
end
$$;
--> statement-breakpoint
-- Moves a note to Papelera with its history (RC-08). Its title is free at once: another note may take it, and a
-- restore then answers `title_taken`.
CREATE FUNCTION cerebro.trash_note(p_id uuid)
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_note cerebro.notes;
begin
  update cerebro.notes k set deleted_at = pg_catalog.now()
   where k.id = p_id and k.owner_user_id = cerebro.person() and k.deleted_at is null
  returning * into v_note;
  if not found then
    raise exception 'note_not_found';
  end if;
  return cerebro.note_result_of('trashed', v_note);
end
$$;
--> statement-breakpoint
-- Puts a trashed note back under its title, or answers `title_taken` and the id of the note that took it (RC-08).
CREATE FUNCTION cerebro.restore_note(p_id uuid)
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := cerebro.person();
  v_note cerebro.notes;
  v_other uuid;
begin
  select * into v_note from cerebro.notes k where k.id = p_id and k.owner_user_id = v_owner for update;
  if not found then
    raise exception 'note_not_found';
  end if;
  if v_note.deleted_at is null then
    return cerebro.note_result_of('restored', v_note);
  end if;
  begin
    update cerebro.notes k set deleted_at = null where k.id = v_note.id returning * into v_note;
    return cerebro.note_result_of('restored', v_note);
  exception when unique_violation then
    select k.id into v_other from cerebro.notes k
     where k.owner_user_id = v_owner and k.id <> v_note.id and k.deleted_at is null and lower(k.title) = lower(v_note.title);
    return cerebro.note_result_of('title_taken', v_note, null, v_other);
  end;
end
$$;
--> statement-breakpoint
-- «Vaciar»: deletes one trashed note and its history for good (RC-08). A live note is never deleted here.
CREATE FUNCTION cerebro.purge_note(p_id uuid)
RETURNS cerebro.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_note cerebro.notes;
begin
  delete from cerebro.notes k
   where k.id = p_id and k.owner_user_id = cerebro.person() and k.deleted_at is not null
  returning * into v_note;
  if not found then
    raise exception 'note_not_in_trash';
  end if;
  return cerebro.note_result_of('purged', v_note);
end
$$;
--> statement-breakpoint
-- A key the person mints by hand for Claude Code (RC-17): `p_hash` is the SHA-256 hex, the key itself never arrives.
CREATE FUNCTION cerebro.mint_key(p_name text, p_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  insert into cerebro.keys (owner_user_id, name, hash) values (cerebro.person(), p_name, p_hash) returning id
$$;
--> statement-breakpoint
CREATE FUNCTION cerebro.revoke_key(p_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  with revoked as (
    update cerebro.keys k set revoked_at = pg_catalog.now()
     where k.id = p_id and k.owner_user_id = cerebro.person() and k.revoked_at is null
    returning k.id
  )
  select exists (select 1 from revoked)
$$;
--> statement-breakpoint
-- The one place a key becomes a person (RC-16, RNC-07). An unknown and a revoked key answer the same null.
-- Stamped at most every five minutes: one MCP session sends many requests, and each would lock the row.
CREATE FUNCTION private.cerebro_key_owner(p_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  with live as (
    select k.id, k.owner_user_id, k.last_used_at, k.client_id
      from cerebro.keys k
     where k.hash = p_hash and k.revoked_at is null
  ),
  stamp as (
    update cerebro.keys k set last_used_at = pg_catalog.now()
      from live
     where k.id = live.id and (live.last_used_at is null or live.last_used_at < pg_catalog.now() - interval '5 minutes')
  ),
  -- A connector in daily use is never swept as idle: its client is stamped on the same throttle.
  client as (
    update cerebro.oauth_clients o set last_active_at = pg_catalog.now()
      from live
     where o.id = live.client_id and o.last_active_at < pg_catalog.now() - interval '5 minutes'
  )
  select live.owner_user_id from live
$$;
--> statement-breakpoint
-- RC-27: read before any session exists, so the server asks a function, not the table.
CREATE FUNCTION private.cerebro_email_allowed(p_email text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  select exists (select 1 from cerebro.allowed_emails e where e.email = lower(btrim(p_email)))
$$;
--> statement-breakpoint
-- Redeems a code once and mints the key it buys (RC-16). The exchange has no session. A code already redeemed is a
-- replay: the key it bought is revoked and the answer is the same refusal. A new key replaces the person's live keys
-- for the same client, so each connection holds one. `p_challenge` is the S256 of the verifier, hashed by the caller.
CREATE FUNCTION private.cerebro_exchange_oauth_code(p_code_hash text, p_challenge text, p_client uuid, p_redirect text, p_key_hash text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  c cerebro.oauth_codes;
  v_key uuid;
begin
  select * into c from cerebro.oauth_codes k where k.code_hash = p_code_hash for update;
  if not found then
    return null;
  end if;
  if c.redeemed_at is not null then
    update cerebro.keys k set revoked_at = pg_catalog.now() where k.id = c.key_id and k.revoked_at is null;
    return null;
  end if;
  if c.created_at + interval '10 minutes' <= pg_catalog.now() or c.code_challenge <> p_challenge
     or c.client_id <> p_client or c.redirect_uri <> p_redirect then
    return null;
  end if;
  update cerebro.keys k set revoked_at = pg_catalog.now()
   where k.owner_user_id = c.owner_user_id and k.client_id = c.client_id and k.revoked_at is null;
  insert into cerebro.keys (owner_user_id, name, hash, client_id)
  select c.owner_user_id, pg_catalog.left(o.client_name, 80), p_key_hash, o.id
    from cerebro.oauth_clients o where o.id = c.client_id
  returning id into v_key;
  update cerebro.oauth_codes k set redeemed_at = pg_catalog.now(), key_id = v_key where k.code_hash = c.code_hash;
  update cerebro.oauth_clients o set last_active_at = pg_catalog.now() where o.id = c.client_id;
  return c.owner_user_id;
end
$$;
--> statement-breakpoint
-- Registers a client. A client a connector may still cache is never swept by age: only one with no activity for
-- 30 days goes (its codes with it), and codes older than a day go. The register throttle, not this sweep, bounds abuse.
CREATE FUNCTION private.cerebro_register_oauth_client(p_name text, p_uris text[])
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  with swept_codes as (
    delete from cerebro.oauth_codes k where k.created_at < pg_catalog.now() - interval '1 day'
  ),
  swept_clients as (
    delete from cerebro.oauth_clients c where c.last_active_at < pg_catalog.now() - interval '30 days'
  )
  insert into cerebro.oauth_clients (client_name, redirect_uris) values (p_name, p_uris) returning id
$$;
--> statement-breakpoint
-- Counts one call in the caller's current window and returns 0 while it is within `p_cap`, else the whole seconds
-- left in the window. One statement, so two calls cannot both slip under the cap.
CREATE FUNCTION private.cerebro_claim_oauth_call(p_bucket text, p_source text, p_cap integer, p_window_seconds integer)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  with swept as (
    delete from cerebro.oauth_calls o where o.window_start < pg_catalog.now() - interval '1 day'
  ),
  slot as (
    select pg_catalog.date_bin(pg_catalog.make_interval(secs => p_window_seconds), pg_catalog.now(), timestamptz 'epoch') as starts
  ),
  claimed as (
    insert into cerebro.oauth_calls (bucket, source, window_start)
    select p_bucket, p_source, slot.starts from slot
    on conflict (bucket, source, window_start)
    do update set count = cerebro.oauth_calls.count + 1
    returning count, window_start
  )
  select case
    when claimed.count <= p_cap then 0
    else greatest(1, pg_catalog.ceil(extract(epoch from claimed.window_start + pg_catalog.make_interval(secs => p_window_seconds) - pg_catalog.now()))::integer)
  end
  from claimed
$$;
--> statement-breakpoint
-- No role reaches a function unless named below: close every one, then open the ones the web calls as the person.
DO $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'cerebro'::regnamespace
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end
$$;
--> statement-breakpoint
-- `private` is HomeFund's too: only the five this migration made are named.
REVOKE ALL ON FUNCTION private.cerebro_key_owner(text) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cerebro_email_allowed(text) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cerebro_exchange_oauth_code(text, text, uuid, text, text) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cerebro_register_oauth_client(text, text[]) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cerebro_claim_oauth_call(text, text, integer, integer) FROM public, "anon", "authenticated", "service_role";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.fold(text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.lower_all(text[]) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.save_note(uuid, integer, text, text, text, text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.append_to_note(text, text, text, text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.replace_once(uuid, text, text, text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.rename_note(uuid, integer, text, text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.trash_note(uuid) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.restore_note(uuid) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.purge_note(uuid) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.mint_key(text, text) TO "authenticated";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cerebro.revoke_key(uuid) TO "authenticated";
