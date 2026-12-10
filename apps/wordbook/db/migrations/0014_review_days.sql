CREATE TABLE "reading"."review_days" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "review_days_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "reading"."review_days" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reading"."review_days" ADD CONSTRAINT "review_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "review_days_select_self" ON "reading"."review_days" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "reading"."review_days"."user_id");--> statement-breakpoint
CREATE POLICY "review_days_insert_self" ON "reading"."review_days" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "reading"."review_days"."user_id");--> statement-breakpoint
CREATE POLICY "review_days_delete_self" ON "reading"."review_days" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "reading"."review_days"."user_id");--> statement-breakpoint
-- Hand-written from here: drizzle-kit diffs no grant. A grade inserts the day once (`on conflict do nothing` needs
-- no update), the feathers panel reads them, and emptying the account deletes them.
REVOKE ALL ON TABLE "reading"."review_days" FROM public, anon, authenticated, service_role;--> statement-breakpoint
ALTER TABLE "reading"."review_days" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, DELETE ON TABLE "reading"."review_days" TO authenticated;--> statement-breakpoint
GRANT INSERT (user_id, day) ON TABLE "reading"."review_days" TO authenticated;
