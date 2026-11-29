import "server-only";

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

/**
 * The only path from the server to Cerebro's tables, as `authenticated` so the policies decide every
 * row. `DATABASE_URL` connects as `postgres`, which bypasses them: without the settle a
 * query returns everyone's rows instead of failing.
 */
export async function withCerebroDb<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const session = await verifiedClaims(createClient);

  return withSettledTransaction<Transaction, T>(
    session,
    "withCerebroDb",
    "cerebro, public",
    (cb) => db.transaction(cb),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}
