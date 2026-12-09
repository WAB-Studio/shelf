-- The advisor flags an extension installed in `public`. Supabase keeps extensions in `extensions`.
-- `nodex.fold` is the only caller of `unaccent` in the repo; it is rebuilt against the new schema in this same
-- migration, which runs in one transaction, so no statement sees the extension moved and the wrapper stale.
CREATE SCHEMA IF NOT EXISTS "extensions";
--> statement-breakpoint
-- `fold` is SECURITY INVOKER: whoever calls it reaches `unaccent` through this schema. Supabase grants it already.
GRANT USAGE ON SCHEMA "extensions" TO "authenticated", "service_role";
--> statement-breakpoint
ALTER EXTENSION unaccent SET SCHEMA "extensions";
--> statement-breakpoint
-- The same body as before with the schema changed; the output is identical, so the stored `search` column and its
-- GIN index stay valid and nothing is rebuilt. The dictionary moves with the extension.
CREATE OR REPLACE FUNCTION nodex.fold(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_text))
$$;
