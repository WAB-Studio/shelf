import { sql } from "drizzle-orm";
import { check, index, pgPolicy, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { finances } from "./_schema";
import { accounts } from "./accounts";

// A subscription HomeFund found that the person said is none (RF-370): its series (account, currency and the
// description's pattern key) is never listed to them again. Each person dismisses for themselves.
export const dismissedSubscriptions = finances.table(
  "dismissed_subscriptions",
  {
    userId: uuid()
      .notNull()
      .default(sql`auth.uid()`)
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    currency: text().notNull(),
    patternKey: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "dismissed_subscriptions_pkey", columns: [t.userId, t.accountId, t.currency, t.patternKey] }),
    check("dismissed_subscriptions_pattern_key_length", sql`length(${t.patternKey}) between 1 and 200`),
    index("dismissed_subscriptions_account_id_idx").on(t.accountId),
    pgPolicy("dismissed_subscriptions_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
    // Only an account the person reads: the foreign key alone ignores row security.
    pgPolicy("dismissed_subscriptions_insert_self", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`${authUid} = ${t.userId} and exists (select 1 from finances.accounts a where a.id = ${t.accountId})`,
    }),
    pgPolicy("dismissed_subscriptions_delete_self", { for: "delete", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
  ],
);
