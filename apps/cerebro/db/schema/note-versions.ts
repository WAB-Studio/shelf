import { sql } from "drizzle-orm";
import { check, index, integer, pgPolicy, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { cerebro } from "./_schema";
import { notes } from "./notes";

// The version a save replaced (RC-07). Insert only, by `cerebro.save_note` and its siblings; the person reads it.
export const noteVersions = cerebro.table(
  "note_versions",
  {
    noteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: text().notNull(),
    folder: text().notNull(),
    body: text().notNull(),
    savedAt: timestamp({ withTimezone: true }).notNull(),
    savedFrom: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.noteId, t.version] }),
    index("note_versions_owner_user_id_idx").on(t.ownerUserId),
    check("note_versions_saved_from_known", sql`${t.savedFrom} in ('web', 'claude')`),
    pgPolicy("note_versions_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
