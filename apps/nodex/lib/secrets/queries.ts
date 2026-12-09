import "server-only";

import { sql } from "drizzle-orm";

import { env } from "@/lib/env";
import { withNodexDb } from "@/lib/session";
import { loadKey, open, seal } from "./crypto";

export type SecretLabel = { label: string; updatedAt: Date; onlyMe: boolean };

// The row a value is bound to: copied under another note or label it no longer opens.
const contextOf = (noteId: string, label: string) => `${noteId}:${label}`;

// RC-40: the labels of a live note's secrets, never a value, and whether each is «solo yo» (RC-45). Needs no key.
export async function listSecretLabels(noteId: string): Promise<SecretLabel[]> {
  const rows = await withNodexDb((tx) =>
    tx.execute<{ label: string; updated_at: string; sealed_by: string }>(sql`select label, updated_at, sealed_by from nodex.secrets where note_id = ${noteId} order by lower(label), label`),
  );
  return rows.map((row) => ({ label: row.label, updatedAt: new Date(row.updated_at), onlyMe: row.sealed_by === "browser" }));
}

export type SaveStatus = "created" | "updated" | "note_not_found" | "only_me";

/**
 * `created` for a new label, `updated` for one overwritten; `note_not_found` for a note that is not the person's live one.
 * A «solo yo» secret (RC-45) is replaced only when `replaceOnlyMe` is set, which Claude never sets: `only_me` otherwise.
 */
export async function saveSecret(input: { noteId: string; label: string; value: string; replaceOnlyMe?: boolean }): Promise<SaveStatus> {
  const key = loadKey(env.NODEX_SECRETS_KEY);
  const sealed = seal(input.value, key, contextOf(input.noteId, input.label));
  return withNodexDb(async (tx) => {
    const rows = await tx.execute<{ created: boolean }>(sql`
      insert into nodex.secrets (note_id, owner_user_id, label, sealed_by, ciphertext, iv, auth_tag, key_version)
      select n.id, auth.uid(), ${input.label}, 'server', ${sealed.ciphertext}, ${sealed.iv}, ${sealed.authTag}, ${sealed.keyVersion}
        from nodex.notes n
       where n.id = ${input.noteId} and n.deleted_at is null
      on conflict (note_id, label)
      do update set sealed_by = 'server', ciphertext = excluded.ciphertext, iv = excluded.iv, auth_tag = excluded.auth_tag, key_version = excluded.key_version, updated_at = now()
       where nodex.secrets.sealed_by = 'server' or ${input.replaceOnlyMe === true}::boolean
      returning (xmax = 0) as created`);
    if (rows.length > 0) return rows[0].created ? "created" : "updated";
    const held = await tx.execute(sql`select 1 from nodex.secrets where note_id = ${input.noteId} and label = ${input.label}`);
    return held.length > 0 ? "only_me" : "note_not_found";
  });
}

export type BrowserSealed = { ciphertext: string; iv: string; authTag: string };

/** Stores what the browser sealed, as it came. The server holds no key that opens it and never tries one. */
export async function saveBrowserSecret(input: BrowserSealed & { noteId: string; label: string }): Promise<"created" | "updated" | "note_not_found"> {
  const rows = await withNodexDb((tx) =>
    tx.execute<{ created: boolean }>(sql`
      insert into nodex.secrets (note_id, owner_user_id, label, sealed_by, ciphertext, iv, auth_tag, key_version)
      select n.id, auth.uid(), ${input.label}, 'browser', ${input.ciphertext}, ${input.iv}, ${input.authTag}, 0
        from nodex.notes n
       where n.id = ${input.noteId} and n.deleted_at is null
      on conflict (note_id, label)
      do update set sealed_by = 'browser', ciphertext = excluded.ciphertext, iv = excluded.iv, auth_tag = excluded.auth_tag, key_version = 0, updated_at = now()
      returning (xmax = 0) as created`),
  );
  return rows.length === 0 ? "note_not_found" : rows[0].created ? "created" : "updated";
}

/** The ciphertext of a «solo yo» secret, for the browser to open; null for a missing label or a server-sealed one. */
export async function readBrowserSecret(noteId: string, label: string): Promise<BrowserSealed | null> {
  const [row] = await withNodexDb((tx) =>
    tx.execute<{ ciphertext: string; iv: string; auth_tag: string }>(sql`
      select s.ciphertext, s.iv, s.auth_tag
        from nodex.secrets s join nodex.notes n on n.id = s.note_id and n.deleted_at is null
       where s.note_id = ${noteId} and s.label = ${label} and s.sealed_by = 'browser'`),
  );
  return row ? { ciphertext: row.ciphertext, iv: row.iv, authTag: row.auth_tag } : null;
}

export type Reader = { source: "web"; via: null } | { source: "claude"; via: string; callerId: string };

export type Revealed =
  | { status: "ok"; value: string; revealId: string | null }
  | { status: "missing" }
  | { status: "only_me" }
  // RC-48: the read went over a limit and was refused; the caller's key is revoked. `attempted` is the count it reached.
  | { status: "revoked"; period: "hour" | "day"; attempted: number };

/**
 * The plain value of one secret. The read is logged (RC-43) in the same transaction and before the value is opened: a
 * read that cannot be logged throws and returns nothing. A Claude read goes through the limit's gate (RC-48) in that same
 * transaction, which on the read past a limit revokes the caller's key and returns no value. A «solo yo» secret (RC-45)
 * answers `only_me` before any key is loaded and before any log row: the server has nothing to open.
 */
export async function revealSecret(noteId: string, label: string, reader: Reader): Promise<Revealed> {
  return withNodexDb(async (tx): Promise<Revealed> => {
    const [row] = await tx.execute<{ ciphertext: string; iv: string; auth_tag: string; sealed_by: string }>(sql`
      select s.ciphertext, s.iv, s.auth_tag, s.sealed_by
        from nodex.secrets s join nodex.notes n on n.id = s.note_id and n.deleted_at is null
       where s.note_id = ${noteId} and s.label = ${label}`);
    if (!row) return { status: "missing" };
    if (row.sealed_by !== "server") return { status: "only_me" };
    const key = loadKey(env.NODEX_SECRETS_KEY);
    let revealId: string | null = null;
    if (reader.source === "claude") {
      const [gate] = await tx.execute<{ status: "ok" | "hour" | "day"; reveal_id: string | null; attempted: number }>(
        sql`select status, reveal_id, attempted from nodex.claude_read_gate(${noteId}, ${label}, ${reader.callerId}, ${reader.via})`,
      );
      if (gate.status !== "ok") return { status: "revoked", period: gate.status, attempted: gate.attempted };
      revealId = gate.reveal_id;
    } else {
      await tx.execute(sql`insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via) values (auth.uid(), ${noteId}, ${label}, 'web', null)`);
    }
    return { status: "ok", value: open({ ciphertext: row.ciphertext, iv: row.iv, authTag: row.auth_tag }, key, contextOf(noteId, label)), revealId };
  });
}

export type RevealEntry = { id: string; noteId: string; noteTitle: string; label: string; source: "web" | "claude"; via: string | null; revealedAt: Date; revoked: boolean };

// RC-43: the person's last reveals, newest first.
export async function listReveals(limit = 50): Promise<RevealEntry[]> {
  const rows = await withNodexDb((tx) =>
    tx.execute<{ id: string; note_id: string; title: string; label: string; source: "web" | "claude"; via: string | null; revealed_at: string; outcome: string }>(sql`
      select r.id, r.note_id, n.title, r.label, r.source, r.via, r.revealed_at, r.outcome
        from nodex.secret_reveals r join nodex.notes n on n.id = r.note_id
       order by r.revealed_at desc, r.id limit ${limit}`),
  );
  return rows.map((row) => ({ id: row.id, noteId: row.note_id, noteTitle: row.title, label: row.label, source: row.source, via: row.via, revealedAt: new Date(row.revealed_at), revoked: row.outcome === "revoked" }));
}

/** True when a secret was there to delete. */
export async function deleteSecret(noteId: string, label: string): Promise<boolean> {
  const rows = await withNodexDb((tx) => tx.execute(sql`delete from nodex.secrets where note_id = ${noteId} and label = ${label} returning 1`));
  return rows.length > 0;
}
