DROP INDEX "finances"."accounts_holder_member_id_idx";--> statement-breakpoint
DROP INDEX "finances"."categories_parent_id_idx";--> statement-breakpoint
DROP INDEX "finances"."member_debts_debtor_member_id_idx";--> statement-breakpoint
DROP INDEX "finances"."member_debts_creditor_member_id_idx";--> statement-breakpoint
CREATE INDEX "transactions_contributed_by_member_id_idx" ON "finances"."transactions" USING btree ("contributed_by_member_id");--> statement-breakpoint
CREATE INDEX "transactions_made_by_member_id_idx" ON "finances"."transactions" USING btree ("made_by_member_id");--> statement-breakpoint
CREATE INDEX "card_deferrals_created_by_idx" ON "finances"."card_deferrals" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "accounts_holder_member_id_idx" ON "finances"."accounts" USING btree ("holder_member_id","group_id");--> statement-breakpoint
CREATE INDEX "categories_parent_id_idx" ON "finances"."categories" USING btree ("parent_id","group_id");--> statement-breakpoint
CREATE INDEX "member_debts_debtor_member_id_idx" ON "finances"."member_debts" USING btree ("debtor_member_id","group_id");--> statement-breakpoint
CREATE INDEX "member_debts_creditor_member_id_idx" ON "finances"."member_debts" USING btree ("creditor_member_id","group_id");