CREATE TABLE "timelog"."mcp_commands" (
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"command_id" uuid NOT NULL,
	"tool" text NOT NULL,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_commands_pkey" PRIMARY KEY("user_id","command_id")
);
--> statement-breakpoint
ALTER TABLE "timelog"."mcp_commands" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "timelog"."time_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"day" date NOT NULL,
	"seconds" integer NOT NULL,
	"tracked_seconds" integer DEFAULT 0 NOT NULL,
	"project" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "time_blocks_kind" CHECK ("timelog"."time_blocks"."kind" in ('meeting', 'study')),
	CONSTRAINT "time_blocks_title_length" CHECK (char_length("timelog"."time_blocks"."title") between 1 and 120),
	CONSTRAINT "time_blocks_seconds_range" CHECK ("timelog"."time_blocks"."seconds" between 1 and 86400),
	CONSTRAINT "time_blocks_tracked_range" CHECK ("timelog"."time_blocks"."tracked_seconds" between 0 and "timelog"."time_blocks"."seconds"),
	CONSTRAINT "time_blocks_project_length" CHECK (char_length("timelog"."time_blocks"."project") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "timelog"."time_blocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "timelog"."mcp_commands" ADD CONSTRAINT "mcp_commands_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timelog"."time_blocks" ADD CONSTRAINT "time_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "time_blocks_user_id_day_idx" ON "timelog"."time_blocks" USING btree ("user_id","day");--> statement-breakpoint
CREATE POLICY "mcp_commands_select_self" ON "timelog"."mcp_commands" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "timelog"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_insert_self" ON "timelog"."mcp_commands" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "timelog"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_update_self" ON "timelog"."mcp_commands" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.uid()) = "timelog"."mcp_commands"."user_id") WITH CHECK ((select auth.uid()) = "timelog"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_delete_self" ON "timelog"."mcp_commands" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "timelog"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "time_blocks_select_self" ON "timelog"."time_blocks" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "timelog"."time_blocks"."user_id");--> statement-breakpoint
CREATE POLICY "time_blocks_insert_self" ON "timelog"."time_blocks" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "timelog"."time_blocks"."user_id");--> statement-breakpoint
-- RT-37, hand-written: drizzle-kit diffs no grant. A person reads and adds their own blocks, never changes one; a call
-- claims its command id (insert), writes its answer in the same transaction (update of result alone) and prunes the
-- caller's commands past 30 days (delete).
REVOKE ALL ON TABLE "timelog"."time_blocks" FROM public, anon, authenticated, service_role;--> statement-breakpoint
REVOKE ALL ON TABLE "timelog"."mcp_commands" FROM public, anon, authenticated, service_role;--> statement-breakpoint
ALTER TABLE "timelog"."time_blocks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "timelog"."mcp_commands" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT ON TABLE "timelog"."time_blocks" TO authenticated;--> statement-breakpoint
GRANT INSERT (kind, title, started_at, day, seconds, tracked_seconds, project) ON TABLE "timelog"."time_blocks" TO authenticated;--> statement-breakpoint
GRANT SELECT, DELETE ON TABLE "timelog"."mcp_commands" TO authenticated;--> statement-breakpoint
GRANT INSERT (command_id, tool) ON TABLE "timelog"."mcp_commands" TO authenticated;--> statement-breakpoint
GRANT UPDATE (result) ON TABLE "timelog"."mcp_commands" TO authenticated;
