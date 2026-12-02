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
       AND pg_get_functiondef(p.oid) LIKE '%cerebro%'
  LOOP
    EXECUTE replace(replace(pg_get_functiondef(r.oid), 'private.cerebro_', 'private.nodex_'), 'cerebro.', 'nodex.');
  END LOOP;

  IF EXISTS (
    SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname IN ('nodex', 'private') AND p.prokind = 'f' AND pg_get_functiondef(p.oid) LIKE '%cerebro%'
  ) THEN
    RAISE EXCEPTION 'a function still names cerebro';
  END IF;
END
$$;
