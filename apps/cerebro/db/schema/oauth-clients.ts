import { sql } from "drizzle-orm";
import { check, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { cerebro } from "./_schema";

// A connector that registered itself (RC-16). Registration is anonymous, so there is no owner and no policy:
// only `private.cerebro_register_oauth_client` and `private.cerebro_exchange_oauth_code` reach it.
export const oauthClients = cerebro
  .table(
    "oauth_clients",
    {
      id: uuid().primaryKey().defaultRandom(),
      clientName: text().notNull(),
      redirectUris: text().array().notNull(),
      createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
      lastActiveAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
      check("oauth_clients_name_length", sql`char_length(${t.clientName}) between 1 and 80`),
      check("oauth_clients_redirect_uris_count", sql`cardinality(${t.redirectUris}) between 1 and 5`),
    ],
  )
  .enableRLS();
