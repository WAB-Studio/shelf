import { sql } from "drizzle-orm";
import { check, index, pgPolicy, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { cerebro } from "./_schema";
import { oauthClients } from "./oauth-clients";

// What Claude presents at `/mcp` (RC-16, RC-17). `hash` is the SHA-256 hex of the key and is in no SELECT grant;
// the person lists their keys, mints and revokes through `cerebro.mint_key` and `cerebro.revoke_key`.
// Revoked, never deleted.
export const keys = cerebro.table(
  "keys",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    name: text().notNull(),
    hash: text().notNull().unique("keys_hash_unique"),
    clientId: uuid().references(() => oauthClients.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("keys_owner_user_id_idx").on(t.ownerUserId),
    index("keys_client_id_idx").on(t.clientId),
    check("keys_name_length", sql`char_length(${t.name}) between 1 and 80`),
    pgPolicy("keys_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
