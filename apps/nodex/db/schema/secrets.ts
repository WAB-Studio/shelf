import { sql } from "drizzle-orm";
import { check, pgPolicy, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";
import { notes } from "./notes";

// A password, PIN or key kept beside a note, never in its body (RC-40). `ciphertext`, `iv` and `auth_tag` are base64 of
// AES-256-GCM; no function of the database reads them, so a note's versions, search, links and export never see a value.
export const secrets = nodex.table(
  "secrets",
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    label: text().notNull(),
    ciphertext: text().notNull(),
    iv: text().notNull(),
    authTag: text().notNull(),
    keyVersion: smallint().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => {
    // The note must be the person's own live one, so a secret never hangs from another person's note.
    const mine = sql`${authUid} = ${t.ownerUserId} and exists (select 1 from nodex.notes n where n.id = ${t.noteId} and n.owner_user_id = ${authUid} and n.deleted_at is null)`;
    return [
      unique("secrets_note_label_unique").on(t.noteId, t.label),
      check("secrets_label_length", sql`char_length(${t.label}) between 1 and 80`),
      check("secrets_key_version_positive", sql`${t.keyVersion} >= 1`),
      pgPolicy("secrets_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
      pgPolicy("secrets_insert_self", { for: "insert", to: authenticatedRole, withCheck: mine }),
      pgPolicy("secrets_update_self", { for: "update", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}`, withCheck: mine }),
      pgPolicy("secrets_delete_self", { for: "delete", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
    ];
  },
);
