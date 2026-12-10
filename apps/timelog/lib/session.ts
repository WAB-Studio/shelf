import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { heldTransactions } from "@repo/mcp-commands/held";
import { createSupabaseServerClient, sessionUser, verifiedClaims, type SessionUser } from "@repo/supabase-auth";
import { withSettledTransaction } from "@repo/supabase-auth/settled-transaction";

import { db } from "@/db/client";
import { supabaseConfig } from "@/lib/env";
import type { ResolvedPerson } from "@/lib/keys";

export type Person = SessionUser;

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Module level: `verifiedClaims` caches on this reference, so a screen's reads share one `getClaims()`.
function createClient() {
  return createSupabaseServerClient(supabaseConfig);
}

type ActingStore = { user: Person; claims: Record<string, unknown> };

const acting = new AsyncLocalStorage<ActingStore>();

// Runs `fn` as the person a key resolved, with no cookie (RT-36).
export function actAs<T>(person: ResolvedPerson, fn: () => Promise<T>): Promise<T> {
  return acting.run(
    { user: person, claims: { sub: person.id, email: person.email, role: "authenticated", aud: "authenticated" } },
    fn,
  );
}

export async function getPerson(): Promise<Person | null> {
  const store = acting.getStore();
  if (store) return store.user;

  return sessionUser(createClient);
}

/**
 * The only path from the server to TimeLog's tables, as `authenticated` so the policies decide every
 * row (RNT-01). `DATABASE_URL` connects as `postgres`, which bypasses them: without the settle a
 * query returns everyone's rows instead of failing.
 */
export async function withTimeDb<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const acted = acting.getStore();
  const joined = held.join(acted?.user.id, fn);
  if (joined) return joined;
  const session = acted ?? (await verifiedClaims(createClient));

  return withSettledTransaction<Transaction, T>(
    session,
    "withTimeDb",
    "timelog, public",
    (cb) => db.transaction(cb),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}

const held = heldTransactions<Transaction>();

/** Runs `fn` in one transaction every `withTimeDb` inside it joins as a savepoint: an MCP command and its answer commit together. */
export function withHeldDb<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const who = acting.getStore()?.user.id;
  if (who === undefined) throw new Error("withHeldDb called outside actAs");
  return withTimeDb((tx) => held.hold(tx, who, () => fn(tx)));
}
