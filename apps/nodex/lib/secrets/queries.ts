import "server-only";

import { sql } from "drizzle-orm";

import { env } from "@/lib/env";
import { withNodexDb } from "@/lib/session";
import { loadKey, open, seal } from "./crypto";

export type SecretLabel = { label: string; updatedAt: Date };

// The row a value is bound to: copied under another note or label it no longer opens.
const contextOf = (noteId: string, label: string) => `${noteId}:${label}`;

// RC-40: the labels of a live note's secrets, never a value. Needs no key.
export async function listSecretLabels(noteId: string): Promise<SecretLabel[]> {
  const rows = await withNodexDb((tx) =>
    tx.execute<{ label: string; updated_at: string }>(sql`select label, updated_at from nodex.secrets where note_id = ${noteId} order by lower(label), label`),
  );
  return rows.map((row) => ({ label: row.label, updatedAt: new Date(row.updated_at) }));
}

/** `created` for a new label, `updated` for one overwritten; `note_not_found` for a note that is not the person's live one. */
export async function saveSecret(input: { noteId: string; label: string; value: string }): Promise<"created" | "updated" | "note_not_found"> {
  const key = loadKey(env.NODEX_SECRETS_KEY);
  const sealed = seal(input.value, key, contextOf(input.noteId, input.label));
  const rows = await withNodexDb((tx) =>
    tx.execute<{ created: boolean }>(sql`
      insert into nodex.secrets (note_id, owner_user_id, label, ciphertext, iv, auth_tag, key_version)
      select n.id, auth.uid(), ${input.label}, ${sealed.ciphertext}, ${sealed.iv}, ${sealed.authTag}, ${sealed.keyVersion}
        from nodex.notes n
       where n.id = ${input.noteId} and n.deleted_at is null
      on conflict (note_id, label)
      do update set ciphertext = excluded.ciphertext, iv = excluded.iv, auth_tag = excluded.auth_tag, key_version = excluded.key_version, updated_at = now()
      returning (xmax = 0) as created`),
  );
  return rows.length === 0 ? "note_not_found" : rows[0].created ? "created" : "updated";
}

export type Reader = { source: "web"; via: null } | { source: "claude"; via: string };

/**
 * The plain value of one secret, or null when the note has no such label. The read is logged (RC-43) in the same
 * transaction and before the value is opened: a read that cannot be logged throws and returns nothing.
 */
export async function revealSecret(noteId: string, label: string, reader: Reader): Promise<string | null> {
  const key = loadKey(env.NODEX_SECRETS_KEY);
  return withNodexDb(async (tx) => {
    const [row] = await tx.execute<{ ciphertext: string; iv: string; auth_tag: string }>(sql`
      select s.ciphertext, s.iv, s.auth_tag
        from nodex.secrets s join nodex.notes n on n.id = s.note_id and n.deleted_at is null
       where s.note_id = ${noteId} and s.label = ${label}`);
    if (!row) return null;
    await tx.execute(sql`
      insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via)
      values (auth.uid(), ${noteId}, ${label}, ${reader.source}, ${reader.via})`);
    return open({ ciphertext: row.ciphertext, iv: row.iv, authTag: row.auth_tag }, key, contextOf(noteId, label));
  });
}

export type RevealEntry = { id: string; noteId: string; noteTitle: string; label: string; source: "web" | "claude"; via: string | null; revealedAt: Date };

// RC-43: the person's last reveals, newest first.
export async function listReveals(limit = 50): Promise<RevealEntry[]> {
  const rows = await withNodexDb((tx) =>
    tx.execute<{ id: string; note_id: string; title: string; label: string; source: "web" | "claude"; via: string | null; revealed_at: string }>(sql`
      select r.id, r.note_id, n.title, r.label, r.source, r.via, r.revealed_at
        from nodex.secret_reveals r join nodex.notes n on n.id = r.note_id
       order by r.revealed_at desc, r.id limit ${limit}`),
  );
  return rows.map((row) => ({ id: row.id, noteId: row.note_id, noteTitle: row.title, label: row.label, source: row.source, via: row.via, revealedAt: new Date(row.revealed_at) }));
}

/** True when a secret was there to delete. */
export async function deleteSecret(noteId: string, label: string): Promise<boolean> {
  const rows = await withNodexDb((tx) => tx.execute(sql`delete from nodex.secrets where note_id = ${noteId} and label = ${label} returning 1`));
  return rows.length > 0;
}
