import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { sha256Hex } from "@/lib/hash";
import { isKey, KEY_PREFIX, newSecret } from "@/lib/key-format";
import { withNodexDb } from "@/lib/session";

export type KeyRow = { id: string; name: string; createdAt: Date; lastUsedAt: Date | null };

/**
 * The person a bearer opens the door for (RC-16, RNC-07), or null: an unknown, a revoked and a malformed key
 * answer alike. Only the hash reaches the database, and it stamps the key's last use.
 */
export async function keyOwner(bearer: string): Promise<string | null> {
  if (!isKey(bearer)) return null;
  const rows = await db.execute<{ owner: string | null }>(sql`select private.nodex_key_owner(${sha256Hex(bearer)}) as owner`);

  return rows[0]?.owner ?? null;
}

/**
 * Who a live key is for the log, the limit and the alert (RC-43, RC-48): the connector's name, or the key's, its owner and
 * the owner's address, and the id its reads are counted under. Null for an unknown or revoked key.
 */
export type KeyCaller = { via: string; email: string; ownerId: string; callerId: string };

export async function keyCaller(bearerHash: string): Promise<KeyCaller | null> {
  const rows = await db.execute<{ via: string; email: string | null; owner_id: string; caller_id: string }>(
    sql`select via, email, owner_id, caller_id from private.nodex_key_caller(${bearerHash})`,
  );

  return rows[0]?.email ? { via: rows[0].via, email: rows[0].email, ownerId: rows[0].owner_id, callerId: rows[0].caller_id } : null;
}

// The person's live keys, newest first; the policy keeps another person's out and the grant keeps `hash` out.
export function listKeys(): Promise<KeyRow[]> {
  return withNodexDb(async (tx) => {
    const rows = await tx.execute<{ id: string; name: string; created_at: string; last_used_at: string | null }>(sql`
      select id, name, created_at, last_used_at from nodex.keys where revoked_at is null order by created_at desc`);

    return rows.map((row) => ({ id: row.id, name: row.name, createdAt: new Date(row.created_at), lastUsedAt: row.last_used_at === null ? null : new Date(row.last_used_at) }));
  });
}

// Shown once (RC-17): the key leaves here and only its hash is kept.
export async function mintKey(name: string): Promise<{ id: string; key: string }> {
  const key = newSecret(KEY_PREFIX);
  const rows = await withNodexDb((tx) => tx.execute<{ id: string }>(sql`select nodex.mint_key(${name}, ${sha256Hex(key)}) as id`));

  return { id: rows[0].id, key };
}

export async function revokeKey(id: string): Promise<boolean> {
  const rows = await withNodexDb((tx) => tx.execute<{ revoked: boolean }>(sql`select nodex.revoke_key(${id}) as revoked`));

  return rows[0]?.revoked === true;
}
