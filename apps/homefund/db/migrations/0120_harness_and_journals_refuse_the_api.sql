-- `harness` and `drizzle` are read and written only by `postgres` (the suites' `DATABASE_URL`, every app's
-- `MIGRATION_DATABASE_URL`), which owns these tables and bypasses RLS. RLS with no policy is defence in depth:
-- a later grant, or exposing either schema through the Data API, still reaches no row as `anon` or `authenticated`.
-- A loop, not a list: each app keeps its own journal, and the retired GoalLog's still sits there. On a fresh stack
-- a journal another app creates after this runs stays without RLS; the schema revoke below still keeps it unreachable.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT n.nspname, c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('harness', 'drizzle') AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.nspname, t.relname);
    EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM public, anon, authenticated, service_role', t.nspname, t.relname);
  END LOOP;
END $$;--> statement-breakpoint
REVOKE ALL ON SCHEMA harness FROM public, anon, authenticated, service_role;--> statement-breakpoint
REVOKE ALL ON SCHEMA drizzle FROM public, anon, authenticated, service_role;
