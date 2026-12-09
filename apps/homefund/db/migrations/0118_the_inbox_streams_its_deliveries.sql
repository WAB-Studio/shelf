-- RF-368, hand-written: drizzle-kit diffs no publication. Supabase Realtime streams a new delivery to its owner alone:
-- it checks each change against the subscriber's SELECT policy (`owner_user_id = auth.uid()`) and column grants.
-- Guarded, so a table already added by hand in the dashboard does not stop the deploy's migration.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'finances' AND tablename = 'ingest_deliveries'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE finances.ingest_deliveries;
  END IF;
END
$$;
