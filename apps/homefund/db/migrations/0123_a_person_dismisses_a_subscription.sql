CREATE TABLE "finances"."dismissed_subscriptions" (
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"account_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"pattern_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dismissed_subscriptions_pkey" PRIMARY KEY("user_id","account_id","currency","pattern_key"),
	CONSTRAINT "dismissed_subscriptions_pattern_key_length" CHECK (length("finances"."dismissed_subscriptions"."pattern_key") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "finances"."dismissed_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "finances"."dismissed_subscriptions" ADD CONSTRAINT "dismissed_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finances"."dismissed_subscriptions" ADD CONSTRAINT "dismissed_subscriptions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "finances"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dismissed_subscriptions_account_id_idx" ON "finances"."dismissed_subscriptions" USING btree ("account_id");--> statement-breakpoint
CREATE POLICY "dismissed_subscriptions_select_self" ON "finances"."dismissed_subscriptions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "finances"."dismissed_subscriptions"."user_id");--> statement-breakpoint
CREATE POLICY "dismissed_subscriptions_insert_self" ON "finances"."dismissed_subscriptions" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "finances"."dismissed_subscriptions"."user_id" and exists (select 1 from finances.accounts a where a.id = "finances"."dismissed_subscriptions"."account_id"));--> statement-breakpoint
CREATE POLICY "dismissed_subscriptions_delete_self" ON "finances"."dismissed_subscriptions" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "finances"."dismissed_subscriptions"."user_id");--> statement-breakpoint
-- RF-370, hand-written: drizzle-kit diffs no grant. A person reads, writes (the series alone; the owner is auth.uid())
-- and takes back their own dismissals; nothing is updated.
REVOKE ALL ON TABLE "finances"."dismissed_subscriptions" FROM public, anon, authenticated, service_role;--> statement-breakpoint
GRANT SELECT, DELETE ON TABLE "finances"."dismissed_subscriptions" TO authenticated;--> statement-breakpoint
GRANT INSERT (account_id, currency, pattern_key) ON TABLE "finances"."dismissed_subscriptions" TO authenticated;
