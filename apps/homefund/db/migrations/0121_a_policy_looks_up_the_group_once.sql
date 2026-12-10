-- RNF-04, RF-235: the select policies read the caller's group and its live members once per statement (InitPlans)
-- instead of calling `is_group_member` per row. `group_members_user_unique` allows one live membership per person,
-- so `group_id = owner_group_id(auth.uid())` decides exactly what `is_group_member(group_id)` decided, and an owner
-- in `group_user_ids()` exactly what `is_group_member(owner_group_id(owner_user_id))` did. Hand-written function;
-- the rest drizzle-kit generated. The personal/group write pairs become one policy each, their branches joined by
-- `or`: the same rows, as Postgres joins permissive policies by `or` anyway. `db:check-rls` rnf04-1..4 prove both.
CREATE OR REPLACE FUNCTION private.group_user_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(m.user_id), '{}') from finances.group_members m
  where m.group_id = private.owner_group_id((select auth.uid())) and m.user_id is not null and m.archived_at is null
$function$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.group_user_ids() FROM public, anon, service_role;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.group_user_ids() TO authenticated;--> statement-breakpoint
ALTER POLICY "accounts_select_group" ON "finances"."accounts" TO authenticated USING (("finances"."accounts"."owner_user_id" = (select auth.uid()) or "finances"."accounts"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."accounts"."group_id" is null and "finances"."accounts"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "accounts_update_writable" ON "finances"."accounts" TO authenticated USING (((select private.can_write_account("finances"."accounts"."id")) or ("finances"."accounts"."group_id" is not null and not "finances"."accounts"."is_shared" and (select private.is_group_leader("finances"."accounts"."group_id"))))) WITH CHECK (((select private.can_write_account("finances"."accounts"."id")) or ("finances"."accounts"."group_id" is not null and (select private.is_group_leader("finances"."accounts"."group_id")))));--> statement-breakpoint
ALTER POLICY "categories_select_member" ON "finances"."categories" TO authenticated USING (("finances"."categories"."owner_user_id" = (select auth.uid()) or "finances"."categories"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."categories"."group_id" is null and "finances"."categories"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "transactions_select_member" ON "finances"."transactions" TO authenticated USING (("finances"."transactions"."owner_user_id" = (select auth.uid()) or "finances"."transactions"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."transactions"."group_id" is null and "finances"."transactions"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "labels_select_member" ON "finances"."labels" TO authenticated USING (("finances"."labels"."owner_user_id" = (select auth.uid()) or "finances"."labels"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."labels"."group_id" is null and "finances"."labels"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "budgets_select_member" ON "finances"."budgets" TO authenticated USING (("finances"."budgets"."owner_user_id" = (select auth.uid()) or "finances"."budgets"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."budgets"."group_id" is null and "finances"."budgets"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "planned_payments_select_member" ON "finances"."planned_payments" TO authenticated USING (("finances"."planned_payments"."owner_user_id" = (select auth.uid()) or "finances"."planned_payments"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."planned_payments"."group_id" is null and "finances"."planned_payments"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "recurring_rules_select_member" ON "finances"."recurring_rules" TO authenticated USING (("finances"."recurring_rules"."owner_user_id" = (select auth.uid()) or "finances"."recurring_rules"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."recurring_rules"."group_id" is null and "finances"."recurring_rules"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "savings_goals_select_member" ON "finances"."savings_goals" TO authenticated USING (("finances"."savings_goals"."owner_user_id" = (select auth.uid()) or "finances"."savings_goals"."group_id" = (select private.owner_group_id((select auth.uid()))) or ("finances"."savings_goals"."group_id" is null and "finances"."savings_goals"."owner_user_id" = any ((select private.group_user_ids())::uuid[]))));--> statement-breakpoint
ALTER POLICY "goal_contributions_select_member" ON "finances"."goal_contributions" TO authenticated USING (exists (select 1 from "finances"."savings_goals" g where g.id = "finances"."goal_contributions"."goal_id" and (g.owner_user_id = (select auth.uid()) or g.group_id = (select private.owner_group_id((select auth.uid()))) or (g.group_id is null and g.owner_user_id = any ((select private.group_user_ids())::uuid[])))));--> statement-breakpoint
ALTER POLICY "audit_log_select_scope" ON "finances"."audit_log" TO authenticated USING (("finances"."audit_log"."owner_user_id" = (select auth.uid()) or "finances"."audit_log"."group_id" = (select private.owner_group_id((select auth.uid()))) or "finances"."audit_log"."actor_user_id" = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "group_members_insert_scope" ON "finances"."group_members" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((((select auth.uid()) = "finances"."group_members"."user_id" and "finances"."group_members"."role" = 'leader' and (select private.group_is_unclaimed("finances"."group_members"."group_id"))) or ((select private.is_group_leader("finances"."group_members"."group_id")) and "finances"."group_members"."user_id" is null and "finances"."group_members"."role" = 'member')));--> statement-breakpoint
CREATE POLICY "categories_insert_scope" ON "finances"."categories" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = "finances"."categories"."owner_user_id" or (select private.is_group_leader("finances"."categories"."group_id"))));--> statement-breakpoint
CREATE POLICY "categories_update_scope" ON "finances"."categories" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((select auth.uid()) = "finances"."categories"."owner_user_id" or (select private.is_group_leader("finances"."categories"."group_id")))) WITH CHECK (((select auth.uid()) = "finances"."categories"."owner_user_id" or (select private.is_group_leader("finances"."categories"."group_id"))));--> statement-breakpoint
CREATE POLICY "categories_delete_scope" ON "finances"."categories" AS PERMISSIVE FOR DELETE TO "authenticated" USING (((select auth.uid()) = "finances"."categories"."owner_user_id" or (select private.is_group_leader("finances"."categories"."group_id"))));--> statement-breakpoint
CREATE POLICY "labels_insert_scope" ON "finances"."labels" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = "finances"."labels"."owner_user_id" or (select private.is_group_leader("finances"."labels"."group_id"))));--> statement-breakpoint
CREATE POLICY "labels_update_scope" ON "finances"."labels" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((select auth.uid()) = "finances"."labels"."owner_user_id" or (select private.is_group_leader("finances"."labels"."group_id")))) WITH CHECK (((select auth.uid()) = "finances"."labels"."owner_user_id" or (select private.is_group_leader("finances"."labels"."group_id"))));--> statement-breakpoint
CREATE POLICY "labels_delete_scope" ON "finances"."labels" AS PERMISSIVE FOR DELETE TO "authenticated" USING (((select auth.uid()) = "finances"."labels"."owner_user_id" or (select private.is_group_leader("finances"."labels"."group_id"))));--> statement-breakpoint
CREATE POLICY "budgets_insert_scope" ON "finances"."budgets" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = "finances"."budgets"."owner_user_id" or (select private.is_group_member("finances"."budgets"."group_id"))));--> statement-breakpoint
CREATE POLICY "budgets_update_scope" ON "finances"."budgets" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((select auth.uid()) = "finances"."budgets"."owner_user_id" or (select private.is_group_member("finances"."budgets"."group_id")))) WITH CHECK (((select auth.uid()) = "finances"."budgets"."owner_user_id" or (select private.is_group_member("finances"."budgets"."group_id"))));--> statement-breakpoint
CREATE POLICY "budgets_delete_scope" ON "finances"."budgets" AS PERMISSIVE FOR DELETE TO "authenticated" USING (((select auth.uid()) = "finances"."budgets"."owner_user_id" or (select private.is_group_member("finances"."budgets"."group_id"))));--> statement-breakpoint
CREATE POLICY "savings_goals_insert_scope" ON "finances"."savings_goals" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = "finances"."savings_goals"."owner_user_id" or (select private.is_group_member("finances"."savings_goals"."group_id"))));--> statement-breakpoint
CREATE POLICY "savings_goals_update_scope" ON "finances"."savings_goals" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((select auth.uid()) = "finances"."savings_goals"."owner_user_id" or (select private.is_group_member("finances"."savings_goals"."group_id")))) WITH CHECK (((select auth.uid()) = "finances"."savings_goals"."owner_user_id" or (select private.is_group_member("finances"."savings_goals"."group_id"))));--> statement-breakpoint
CREATE POLICY "savings_goals_delete_scope" ON "finances"."savings_goals" AS PERMISSIVE FOR DELETE TO "authenticated" USING (((select auth.uid()) = "finances"."savings_goals"."owner_user_id" or (select private.is_group_member("finances"."savings_goals"."group_id"))));--> statement-breakpoint
DROP POLICY "group_members_insert_leader_claim" ON "finances"."group_members" CASCADE;--> statement-breakpoint
DROP POLICY "group_members_insert_member" ON "finances"."group_members" CASCADE;--> statement-breakpoint
DROP POLICY "accounts_update_leader_reshare" ON "finances"."accounts" CASCADE;--> statement-breakpoint
DROP POLICY "categories_insert_personal" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "categories_insert_group" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "categories_update_personal" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "categories_update_group" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "categories_delete_personal" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "categories_delete_group" ON "finances"."categories" CASCADE;--> statement-breakpoint
DROP POLICY "labels_insert_personal" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "labels_insert_group" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "labels_update_personal" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "labels_update_group" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "labels_delete_personal" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "labels_delete_group" ON "finances"."labels" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_insert_personal" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_insert_group" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_update_personal" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_update_group" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_delete_personal" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "budgets_delete_group" ON "finances"."budgets" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_insert_personal" ON "finances"."savings_goals" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_insert_group" ON "finances"."savings_goals" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_update_personal" ON "finances"."savings_goals" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_update_group" ON "finances"."savings_goals" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_delete_personal" ON "finances"."savings_goals" CASCADE;--> statement-breakpoint
DROP POLICY "savings_goals_delete_group" ON "finances"."savings_goals" CASCADE;