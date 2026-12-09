CREATE TABLE "nodex"."secret_reveals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"label" text NOT NULL,
	"source" text NOT NULL,
	"via" text,
	"revealed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secret_reveals_source_known" CHECK ("nodex"."secret_reveals"."source" in ('web', 'claude')),
	CONSTRAINT "secret_reveals_via_for_claude" CHECK (("nodex"."secret_reveals"."source" = 'claude') = ("nodex"."secret_reveals"."via" is not null))
);
--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ADD CONSTRAINT "secret_reveals_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ADD CONSTRAINT "secret_reveals_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "secret_reveals_owner_revealed_idx" ON "nodex"."secret_reveals" USING btree ("owner_user_id","revealed_at" DESC NULLS LAST);--> statement-breakpoint
CREATE POLICY "secret_reveals_select_self" ON "nodex"."secret_reveals" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "nodex"."secret_reveals"."owner_user_id");--> statement-breakpoint
CREATE POLICY "secret_reveals_insert_self" ON "nodex"."secret_reveals" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "nodex"."secret_reveals"."owner_user_id" and exists (select 1 from nodex.secrets s where s.note_id = "nodex"."secret_reveals"."note_id" and s.label = "nodex"."secret_reveals"."label" and s.owner_user_id = (select auth.uid())));--> statement-breakpoint
REVOKE ALL ON TABLE "nodex"."secret_reveals" FROM "anon", "authenticated", "service_role";--> statement-breakpoint
-- The person reads the log and the server appends to it as the person; nothing updates or deletes a row.
GRANT SELECT, INSERT ON TABLE "nodex"."secret_reveals" TO "authenticated";--> statement-breakpoint
-- RC-43: who a key is and where to write to its owner, for the log and the alert. No API role runs it.
CREATE FUNCTION private.nodex_key_caller(p_hash text)
RETURNS TABLE (via text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  select coalesce(o.client_name, k.name), u.email::text
    from nodex.keys k
    join auth.users u on u.id = k.owner_user_id
    left join nodex.oauth_clients o on o.id = k.client_id
   where k.hash = p_hash and k.revoked_at is null
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.nodex_key_caller(text) FROM public, "anon", "authenticated", "service_role";