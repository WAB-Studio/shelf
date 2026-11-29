import { sql } from "drizzle-orm";
import { jsonb, pgPolicy, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { cerebro } from "./_schema";

// Where each note sits on the map (RC-34): note id to `{ x, y }`. The browser writes it, so the policies are the whole gate.
export const mapLayout = cerebro.table(
  "map_layout",
  {
    ownerUserId: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    positions: jsonb().notNull().default(sql`'{}'::jsonb`),
    savedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("map_layout_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
    pgPolicy("map_layout_insert_self", { for: "insert", to: authenticatedRole, withCheck: sql`${authUid} = ${t.ownerUserId}` }),
    pgPolicy("map_layout_update_self", {
      for: "update",
      to: authenticatedRole,
      using: sql`${authUid} = ${t.ownerUserId}`,
      withCheck: sql`${authUid} = ${t.ownerUserId}`,
    }),
  ],
);
