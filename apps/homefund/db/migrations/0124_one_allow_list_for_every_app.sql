-- RF-145, hand-written: one list of who may sign in, shared by HomeFund, Nodex, TimeLog and WordBook, so an address
-- added once opens every app. Each app's migration makes it if it is not there yet, so they apply in any order; the
-- lock keeps two apps migrating at once from racing on it.
SELECT pg_advisory_xact_lock(hashtext('access.allowed_emails'))
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS access
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS access.allowed_emails (
	email text PRIMARY KEY NOT NULL,
	added_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT allowed_emails_email_shape CHECK (email = lower(btrim(email)) AND position('@' in email) > 1)
)
--> statement-breakpoint
-- RLS on, no policy and no grant: only the server's own pool, the owner, reads or writes it.
ALTER TABLE access.allowed_emails ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
REVOKE ALL ON SCHEMA access FROM PUBLIC, anon, authenticated, service_role
--> statement-breakpoint
REVOKE ALL ON TABLE access.allowed_emails FROM PUBLIC, anon, authenticated, service_role
--> statement-breakpoint
-- Everyone this app already let in stays in, with the day they were first listed.
INSERT INTO access.allowed_emails (email, added_at)
SELECT email, added_at FROM finances.allowed_emails
ON CONFLICT (email) DO NOTHING
--> statement-breakpoint
DROP TABLE finances.allowed_emails
--> statement-breakpoint
-- The app keeps its name for the list: every read, join and insert it already makes goes to the shared one.
CREATE VIEW finances.allowed_emails AS SELECT email, added_at FROM access.allowed_emails
--> statement-breakpoint
-- An insert that names only the address is stamped now, as it was on the table.
ALTER VIEW finances.allowed_emails ALTER COLUMN added_at SET DEFAULT now()
--> statement-breakpoint
REVOKE ALL ON TABLE finances.allowed_emails FROM PUBLIC, anon, authenticated, service_role
--> statement-breakpoint
-- RF-43/45: the list stays audited like every other write, now on the shared table; an address another app adds is
-- logged here too, with no actor and no scope, as a seed is.
CREATE OR REPLACE TRIGGER capture_audit AFTER INSERT OR UPDATE OR DELETE ON access.allowed_emails
  FOR EACH ROW EXECUTE FUNCTION private.capture_audit()
