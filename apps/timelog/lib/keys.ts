import { accessTokenVerifier } from "@repo/supabase-auth/bearer";
import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { isEmailAllowed } from "@/lib/auth";
import { supabaseConfig } from "@/lib/env";
import { fingerprint, mintKey } from "@/lib/key-format";
import type { Transaction } from "@/lib/session";

declare const brand: unique symbol;

// Only `resolveKey` and `resolveAccessToken` build one, so nothing names a person by hand.
export type ResolvedPerson = {
  readonly id: string;
  readonly email: string;
  readonly [brand]: true;
};

// One statement through `timelog.person_for_key`, never Supabase Auth; it stamps the key's last use.
export async function resolveKey(key: string): Promise<ResolvedPerson | null> {
  const rows = await db.execute<{ user_id: string; email: string }>(
    sql`select user_id, email from timelog.person_for_key(${fingerprint(key)})`,
  );
  const row = rows[0];
  if (!row) return null;

  return { id: row.user_id, email: row.email } as ResolvedPerson;
}

const signedInUser = accessTokenVerifier(supabaseConfig, isEmailAllowed);

// The person a verified Supabase access token in `Authorization` names, when they are on the allow-list (RT-08, RT-36):
// one sign-in opens TimeLog as a key does. The verifier's other answers pass through unchanged.
export async function resolveAccessToken(authorization: string | null): Promise<ResolvedPerson | null | undefined | "unavailable"> {
  const user = await signedInUser(authorization);
  return typeof user === "object" && user !== null ? ({ id: user.id, email: user.email } as ResolvedPerson) : user;
}

// Under the caller's settled transaction, so the policies check the person is the caller (RT-06).
export async function issueKey(tx: Transaction, personId: string, name: string): Promise<{ id: string; key: string }> {
  const { key, hash, hint } = mintKey();
  const rows = await tx.execute<{ id: string }>(sql`
    insert into timelog.access_keys (user_id, name, key_hash, hint)
    values (${personId}, ${name}, ${hash}, ${hint})
    returning id`);

  return { id: rows[0].id, key };
}
