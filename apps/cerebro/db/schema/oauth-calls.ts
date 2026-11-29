import { sql } from "drizzle-orm";
import { check, integer, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { cerebro } from "./_schema";

// The registration throttle (RC-16): one row per caller, bucket and window. Reached by
// `private.cerebro_claim_oauth_call` alone.
export const oauthCalls = cerebro
  .table(
    "oauth_calls",
    {
      bucket: text().notNull(),
      source: text().notNull(),
      windowStart: timestamp({ withTimezone: true }).notNull(),
      count: integer().notNull().default(1),
    },
    (t) => [primaryKey({ columns: [t.bucket, t.source, t.windowStart] }), check("oauth_calls_bucket_known", sql`${t.bucket} in ('register')`)],
  )
  .enableRLS();
