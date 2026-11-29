import { sql } from "drizzle-orm";
import { index, pgPolicy, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { cerebro } from "./_schema";
import { keys } from "./keys";
import { oauthClients } from "./oauth-clients";

// A code the consent screen issued (RC-16), valid ten minutes from `created_at`. The consenting person inserts it
// under a column-scoped grant (owner, client, hash, challenge, redirect), so the insert is raw SQL naming those
// columns: the builder names every column and would be refused. Redeemed once by `private.cerebro_exchange_oauth_code`.
export const oauthCodes = cerebro.table(
  "oauth_codes",
  {
    codeHash: text().primaryKey(),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    clientId: uuid()
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    codeChallenge: text().notNull(),
    redirectUri: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    redeemedAt: timestamp({ withTimezone: true }),
    keyId: uuid().references(() => keys.id, { onDelete: "set null" }),
  },
  (t) => [
    index("oauth_codes_owner_user_id_idx").on(t.ownerUserId),
    index("oauth_codes_client_id_idx").on(t.clientId),
    index("oauth_codes_key_id_idx").on(t.keyId),
    pgPolicy("oauth_codes_insert", { for: "insert", to: authenticatedRole, withCheck: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
