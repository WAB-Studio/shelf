import { sql } from "drizzle-orm";
import { check, integer, pgPolicy, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";

// What the person's browser needs to open their «solo yo» secrets (RC-45): the salt and cost of the key derivation and
// a verifier that tells a wrong passphrase from a right one. The passphrase and the key it derives are never here.
// One row per person; changing the passphrase is not offered, so no policy updates or deletes it.
export const vault = nodex.table(
  "vault",
  {
    ownerUserId: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    kdf: text().notNull(),
    iterations: integer().notNull(),
    // base64 of 16 random bytes.
    salt: text().notNull(),
    // AES-256-GCM of a fixed string under the derived key: base64 of ciphertext with its tag, and of the iv.
    verifier: text().notNull(),
    verifierIv: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("vault_kdf_known", sql`${t.kdf} = 'pbkdf2-sha256'`),
    check("vault_iterations_floor", sql`${t.iterations} >= 600000`),
    pgPolicy("vault_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
    pgPolicy("vault_insert_self", { for: "insert", to: authenticatedRole, withCheck: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
