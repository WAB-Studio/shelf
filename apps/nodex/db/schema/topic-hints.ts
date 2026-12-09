import { sql } from "drizzle-orm";
import { check, index, pgPolicy, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";
import { notes } from "./notes";

// A note that looks like the same topic as another and does not say so (RC-55). Computed by the `notes_vigencia`
// trigger at each save; `dismissed_at` is the person's «No tienen que ver», written by `nodex.dismiss_hint`.
export const topicHints = nodex.table(
  "topic_hints",
  {
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    noteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    otherId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    dismissedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.noteId, t.otherId] }),
    index("topic_hints_other_idx").on(t.otherId),
    index("topic_hints_owner_user_id_idx").on(t.ownerUserId),
    check("topic_hints_distinct", sql`${t.noteId} <> ${t.otherId}`),
    pgPolicy("topic_hints_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
