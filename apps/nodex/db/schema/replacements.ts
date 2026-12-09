import { sql } from "drizzle-orm";
import { index, pgPolicy, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";
import { notes } from "./notes";

// «Reemplaza a: [[Título]]» (RC-53): one row per note the new one declares it replaces. Written only by the
// `notes_vigencia` trigger, which rebuilds a note's rows on each save; the person reads them.
export const replacements = nodex.table(
  "replacements",
  {
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    noteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    replacesId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.noteId, t.replacesId] }),
    index("replacements_replaces_idx").on(t.replacesId),
    index("replacements_owner_user_id_idx").on(t.ownerUserId),
    pgPolicy("replacements_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
