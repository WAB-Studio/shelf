CREATE TABLE "nodex"."secrets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"ciphertext" text NOT NULL,
	"iv" text NOT NULL,
	"auth_tag" text NOT NULL,
	"key_version" smallint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secrets_note_label_unique" UNIQUE("note_id","label"),
	CONSTRAINT "secrets_label_length" CHECK (char_length("nodex"."secrets"."label") between 1 and 80),
	CONSTRAINT "secrets_key_version_positive" CHECK ("nodex"."secrets"."key_version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "nodex"."secrets" FROM "anon", "authenticated", "service_role";--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ADD CONSTRAINT "secrets_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ADD CONSTRAINT "secrets_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "secrets_select_self" ON "nodex"."secrets" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "nodex"."secrets"."owner_user_id");--> statement-breakpoint
CREATE POLICY "secrets_insert_self" ON "nodex"."secrets" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "nodex"."secrets"."owner_user_id" and exists (select 1 from nodex.notes n where n.id = "nodex"."secrets"."note_id" and n.owner_user_id = (select auth.uid()) and n.deleted_at is null));--> statement-breakpoint
CREATE POLICY "secrets_update_self" ON "nodex"."secrets" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.uid()) = "nodex"."secrets"."owner_user_id") WITH CHECK ((select auth.uid()) = "nodex"."secrets"."owner_user_id" and exists (select 1 from nodex.notes n where n.id = "nodex"."secrets"."note_id" and n.owner_user_id = (select auth.uid()) and n.deleted_at is null));--> statement-breakpoint
CREATE POLICY "secrets_delete_self" ON "nodex"."secrets" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "nodex"."secrets"."owner_user_id");
--> statement-breakpoint
-- The server reads and writes it as the person; the policies decide every row. Only ciphertext is ever stored.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "nodex"."secrets" TO "authenticated";
