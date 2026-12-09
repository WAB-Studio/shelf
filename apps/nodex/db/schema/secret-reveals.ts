import { sql } from "drizzle-orm";
import { check, index, pgPolicy, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";
import { notes } from "./notes";

// One row per value handed out (RC-43): the web's «Mostrar» and «Copiar», and Claude's `read_secret`. The person reads
// it and appends to it in the same transaction as the reveal; no grant updates or deletes a row.
export const secretReveals = nodex.table(
  "secret_reveals",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    noteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    label: text().notNull(),
    source: text().notNull(),
    // The key's name, or the connector's, when Claude read it; null for the web.
    via: text(),
    revealedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("secret_reveals_owner_revealed_idx").on(t.ownerUserId, t.revealedAt.desc()),
    check("secret_reveals_source_known", sql`${t.source} in ('web', 'claude')`),
    check("secret_reveals_via_for_claude", sql`(${t.source} = 'claude') = (${t.via} is not null)`),
    pgPolicy("secret_reveals_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
    pgPolicy("secret_reveals_insert_self", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`${authUid} = ${t.ownerUserId} and exists (select 1 from nodex.secrets s where s.note_id = ${t.noteId} and s.label = ${t.label} and s.owner_user_id = ${authUid})`,
    }),
  ],
);
