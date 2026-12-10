CREATE TABLE "reading"."mcp_commands" (
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"command_id" uuid NOT NULL,
	"tool" text NOT NULL,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_commands_pkey" PRIMARY KEY("user_id","command_id")
);
--> statement-breakpoint
ALTER TABLE "reading"."mcp_commands" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reading"."mcp_commands" ADD CONSTRAINT "mcp_commands_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "mcp_commands_select_self" ON "reading"."mcp_commands" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "reading"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_insert_self" ON "reading"."mcp_commands" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "reading"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_update_self" ON "reading"."mcp_commands" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.uid()) = "reading"."mcp_commands"."user_id") WITH CHECK ((select auth.uid()) = "reading"."mcp_commands"."user_id");--> statement-breakpoint
CREATE POLICY "mcp_commands_delete_self" ON "reading"."mcp_commands" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "reading"."mcp_commands"."user_id");--> statement-breakpoint
-- RL-100, hand-written: drizzle-kit diffs no grant. A call claims its command id (insert), writes its answer in the
-- same transaction (update of result alone) and prunes the caller's commands past 30 days (delete); nothing else.
REVOKE ALL ON TABLE "reading"."mcp_commands" FROM public, anon, authenticated, service_role;--> statement-breakpoint
ALTER TABLE "reading"."mcp_commands" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, DELETE ON TABLE "reading"."mcp_commands" TO authenticated;--> statement-breakpoint
GRANT INSERT (command_id, tool) ON TABLE "reading"."mcp_commands" TO authenticated;--> statement-breakpoint
GRANT UPDATE (result) ON TABLE "reading"."mcp_commands" TO authenticated;
