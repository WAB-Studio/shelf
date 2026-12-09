import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { heldTransactions } from "@repo/mcp-commands/held";
import { verifiedClaims, type SessionUser } from "@repo/supabase-auth";
import { withSettledTransaction } from "@repo/supabase-auth/settled-transaction";
import { getLocale } from "next-intl/server";

import { db } from "@/db/client";
import { redirect } from "@/i18n/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type { SessionUser };

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// The verified JWT payload. It never leaves this module: callers get the two
// fields below, so no policy decision can ever be made from a claim we control.
// Deduplicated per request: the layout, every guard and every query ask for the
// same session. Passes `createSupabaseServerClient` itself — a stable, module-level
// reference, not a freshly built client — so the package's `cache()` keeps
// hitting one entry across every call in the request. That reference is also
// the one the harness stub replaces, so the harness renders no request for
// `cookies()` to read.
function getVerifiedClaims() {
  return acting.getStore() ?? verifiedClaims(createSupabaseServerClient);
}

type Acting = { claims: Record<string, unknown>; user: SessionUser };

const acting = new AsyncLocalStorage<Acting>();

/**
 * Runs `fn` as an owner a bearer credential already resolved (`/mcp`, RF-144), with no cookie:
 * inside it every query and guard of this module takes that owner instead of the request's. The
 * id is one `resolveWebhookCredential` returned, never one read from a payload; `run`, not
 * `enterWith`, so the identity ends with `fn`.
 */
export function actAsCredentialOwner<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (!userId) throw new Error("actAsCredentialOwner called without a user id");
  return acting.run(
    { user: { id: userId, email: "" }, claims: { sub: userId, role: "authenticated", aud: "authenticated" } },
    fn,
  );
}

/** Whether the caller is a bearer credential's owner (`/mcp`) and not a signed-in person: how a write tells Claude from the web. */
export function actingForCredential(): boolean {
  return acting.getStore() !== undefined;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  return (await getVerifiedClaims())?.user ?? null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user) return user;

  // Returns `never`; the return keeps control-flow analysis on the caller side.
  return redirect({ href: "/login", locale: await getLocale() });
}

/**
 * The only path from the server to fund data. Opens a transaction that runs as
 * `authenticated` — a role that neither owns `app_users` nor holds BYPASSRLS —
 * so the policies decide every row, not the query.
 *
 * Throwing here is the guard. A caller pairs `getSessionUser()` with this only
 * when it needs `user.id` in a statement, or when `null` already means "the
 * policies did not show you this"; anywhere else the check buys nothing.
 */
export async function withUserDb<T>(
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  // Inside `withSharedTransaction` the read joins the screen's transaction, already settled under this
  // request's verified session: no second claims read, which would queue behind the first.
  const shared = sharedTransaction.getStore();
  if (shared) return fn(shared.tx);
  const joined = held.join(acting.getStore()?.user.id, fn);
  if (joined) return joined;

  const session = await getVerifiedClaims();

  // No fallback to an unrestricted connection: without a session there is no query.
  // `search_path` is what lets raw SQL keep naming a table unqualified now
  // that the tables live in `finances` rather than `public`.
  return withSettledTransaction(
    session,
    "withUserDb",
    "finances, public",
    db.transaction.bind(db),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}

const held = heldTransactions<Transaction>();

/** Runs `fn` in one transaction every `withUserDb` inside it joins as a savepoint: an MCP command and its answer commit together. */
export function withHeldDb<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const who = acting.getStore()?.user.id;
  if (!who) throw new Error("withHeldDb called outside actAsCredentialOwner");
  return withUserDb((tx) => held.hold(tx, who, () => fn(tx)));
}

type SharedTransaction = { tx: Transaction };

const sharedTransaction = new AsyncLocalStorage<SharedTransaction>();

/**
 * Runs `fn` inside ONE settled transaction that every `withUserDb` read it starts joins,
 * so a screen's fan-out pays one BEGIN, settle and COMMIT and takes one pool connection
 * instead of one per loader. Reads only: a statement that fails aborts the transaction
 * for every read still running in it, so a block that may fail alone goes in a scope of
 * its own. A write belongs outside, in its own `withUserDb`.
 */
export function withSharedTransaction<T>(fn: () => Promise<T>): Promise<T> {
  return withUserDb((tx) => sharedTransaction.run({ tx }, fn));
}

/**
 * Runs `fn` on a transaction the caller already holds, or opens one. A loader
 * takes the optional `tx` so a screen can fan several reads out inside ONE
 * transaction and pay its BEGIN, settle and COMMIT once.
 */
export function withUserDbOrTx<T>(
  tx: Transaction | undefined,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return tx ? fn(tx) : withUserDb(fn);
}

/**
 * `withUserDb` for a caller that has no Supabase session but has already resolved
 * a user id from a verified credential — the webhook ingest, and it alone. The
 * `userId` it passes is one it verified; it is NEVER a value read from a request
 * payload. Like `withUserDb`, this never falls back to an unrestricted connection.
 *
 * The settle statement is identical to `withUserDb`'s: same single statement, same
 * `authenticated` role, same `request.jwt.claims` key. The ONLY difference is that
 * the claims are synthesised here rather than read from a Supabase session.
 */
export async function withImpersonatedDb<T>(
  userId: string,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  // This helper must never run without a resolved user id: no fallback, no anon.
  if (!userId) throw new Error("withImpersonatedDb called without a user id");

  return actAsCredentialOwner(userId, () => withUserDb(fn));
}
