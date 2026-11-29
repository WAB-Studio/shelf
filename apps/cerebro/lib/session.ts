import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { createSupabaseServerClient, sessionUser, verifiedClaims, type SessionUser } from "@repo/supabase-auth";
import { withSettledTransaction } from "@repo/supabase-auth/settled-transaction";

import { db } from "@/db/client";
import { supabaseConfig } from "@/lib/env";

export type Person = SessionUser;

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Module level: `verifiedClaims` caches on this reference, so a screen's reads share one `getClaims()`.
function createClient() {
  return createSupabaseServerClient(supabaseConfig);
}

export function getPerson(): Promise<Person | null> {
  return sessionUser(createClient);
}

const acting = new AsyncLocalStorage<{ claims: Record<string, unknown> }>();

/**
 * Runs `fn` as the owner of a Cerebro key `/mcp` already resolved (RC-16), with no cookie: inside it
 * `withCerebroDb` settles on that owner's claims, so the policies scope a tool as they scope the web.
 * The id is one `keyOwner` returned, never one read from a payload.
 */
export function actAsKeyOwner<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (!userId) throw new Error("actAsKeyOwner called without a user id");
  return acting.run({ claims: { sub: userId, role: "authenticated", aud: "authenticated" } }, fn);
}

/**
 * The only path from the server to Cerebro's tables, as `authenticated` so the policies decide every
 * row. `DATABASE_URL` connects as `postgres`, which bypasses them: without the settle a
 * query returns everyone's rows instead of failing.
 */
export async function withCerebroDb<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const session = acting.getStore() ?? (await verifiedClaims(createClient));

  return withSettledTransaction<Transaction, T>(
    session,
    "withCerebroDb",
    "cerebro, public",
    (cb) => db.transaction(cb),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}
