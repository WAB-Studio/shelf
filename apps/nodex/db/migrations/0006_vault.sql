CREATE TABLE "nodex"."vault" (
	"owner_user_id" uuid PRIMARY KEY NOT NULL,
	"kdf" text NOT NULL,
	"iterations" integer NOT NULL,
	"salt" text NOT NULL,
	"verifier" text NOT NULL,
	"verifier_iv" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_kdf_known" CHECK ("nodex"."vault"."kdf" = 'pbkdf2-sha256'),
	CONSTRAINT "vault_iterations_floor" CHECK ("nodex"."vault"."iterations" >= 600000)
);
--> statement-breakpoint
ALTER TABLE "nodex"."vault" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "nodex"."vault" FROM "anon", "authenticated", "service_role";--> statement-breakpoint
-- The person creates their vault once and reads it back to unlock; nothing updates or deletes it.
GRANT SELECT, INSERT ON TABLE "nodex"."vault" TO "authenticated";--> statement-breakpoint
ALTER TABLE "nodex"."secrets" DROP CONSTRAINT "secrets_key_version_positive";--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ADD COLUMN "sealed_by" text DEFAULT 'server' NOT NULL;--> statement-breakpoint
ALTER TABLE "nodex"."vault" ADD CONSTRAINT "vault_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ADD CONSTRAINT "secrets_sealed_by_known" CHECK ("nodex"."secrets"."sealed_by" in ('server', 'browser'));--> statement-breakpoint
ALTER TABLE "nodex"."secrets" ADD CONSTRAINT "secrets_sealed_by_key_version" CHECK (("nodex"."secrets"."sealed_by" = 'server' and "nodex"."secrets"."key_version" >= 1) or ("nodex"."secrets"."sealed_by" = 'browser' and "nodex"."secrets"."key_version" = 0));--> statement-breakpoint
CREATE POLICY "vault_select_self" ON "nodex"."vault" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "nodex"."vault"."owner_user_id");--> statement-breakpoint
CREATE POLICY "vault_insert_self" ON "nodex"."vault" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "nodex"."vault"."owner_user_id");