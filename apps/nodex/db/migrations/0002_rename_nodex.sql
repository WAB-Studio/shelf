-- The app is Nodex: its schema and its `private` helpers take the name. Tables, policies, generated columns, triggers
-- and grants follow the schema by oid; a function body is text, so each one that names the old schema is redefined.
ALTER SCHEMA cerebro RENAME TO nodex;
--> statement-breakpoint
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'private' AND p.proname LIKE 'cerebro\_%'
  LOOP
    EXECUTE format('ALTER FUNCTION %s RENAME TO %I', r.oid::regprocedure, 'nodex_' || substr(r.proname, 9));
  END LOOP;

  FOR r IN
    SELECT p.oid
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE p.prokind = 'f'
       AND (n.nspname = 'nodex' OR (n.nspname = 'private' AND p.proname LIKE 'nodex\_%'))
       AND CASE WHEN p.prokind = 'f' THEN pg_get_functiondef(p.oid) END LIKE '%cerebro%'
  LOOP
    EXECUTE regexp_replace(regexp_replace(pg_get_functiondef(r.oid), '\mprivate\.cerebro_', 'private.nodex_', 'g'), '\mcerebro\.', 'nodex.', 'g');
  END LOOP;

  IF EXISTS (
    SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\_%'
       AND CASE WHEN p.prokind = 'f' THEN pg_get_functiondef(p.oid) END ~ '\mcerebro[._]'
  ) THEN
    RAISE EXCEPTION 'a function still names cerebro';
  END IF;
END
$$;
