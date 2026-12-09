import "server-only";

import { randomBytes } from "node:crypto";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { insertRow } from "@/db/insert-row";
import { listAccounts } from "@/db/queries/accounts";
import { listScopedCategories } from "@/db/queries/categories";
import { callerGroupInfo } from "@/db/queries/groups";
import type { ScopedCategoryNode } from "@/db/queries/categories";
import { ingestDeliveries, webhookCredentials } from "@/db/schema";
import { requireUser, withImpersonatedDb, withUserDb, type Transaction } from "@/db/session";
import { pgErrorCode } from "@/lib/db-error";
import { sha256Hex } from "@/lib/hash";
import type { CredentialKind } from "@/lib/validation/webhook";

// The bearer a webhook presents, and the SHA-256 of it the row keeps. Only the
// hash is ever stored, so a raw token exists in exactly two places: this file's
// `issue` return and `resolve`'s input. It is shown once and never re-derivable.
function tokenHashOf(token: string): string {
  return sha256Hex(token);
}

// A conversation spends several requests per answer, so a Claude key gets a window wider than a webhook's (RF-144).
export const CLAUDE_KEY_RATE_LIMIT_PER_MIN = 600;

export type CredentialPurpose = "ingest" | "mcp" | "widget";

export type IssueWebhookCredentialArgs = {
  name: string;
  // What the key opens (RF-144); a webhook key unless named.
  purpose?: CredentialPurpose;
  // What the key is for (RF-203); `other` unless named.
  kind?: CredentialKind;
  defaultAccountId: string | null;
  defaultCategoryId: string | null;
  rateLimitPerMin?: number;
};

/**
 * Mint a credential and hand back its raw bearer once (RF-86). The token is a
 * `whk_`-prefixed base64url of 32 random bytes; only its hash lands in the row,
 * so this return is the single moment the plaintext exists. One round trip; the
 * owner is trigger-stamped from the session, never named here.
 */
export async function issueWebhookCredential({
  name,
  defaultAccountId,
  defaultCategoryId,
  rateLimitPerMin = 60,
  purpose = "ingest",
  kind = "other",
}: IssueWebhookCredentialArgs): Promise<{ id: string; token: string }> {
  const token = `whk_${randomBytes(32).toString("base64url")}`;
  const tokenHash = tokenHashOf(token);

  return withUserDb(async (tx) => {
    // `owner_user_id` is stamped by the owner trigger and absent from the
    // INSERT grant.
    const [row] = await insertRow(
      tx,
      webhookCredentials,
      { name, tokenHash, defaultAccountId, defaultCategoryId, rateLimitPerMin, purpose, kind },
      { returning: { id: webhookCredentials.id } },
    );

    return { id: row.id, token };
  });
}

export type WebhookCredentialRow = {
  id: string;
  name: string;
  defaultAccountId: string | null;
  defaultCategoryId: string | null;
  rateLimitPerMin: number;
  purpose: CredentialPurpose;
  kind: CredentialKind;
  // Inbox deliveries that came in through this key in the last 30 days (RF-203).
  deliveriesLast30Days: number;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

// The caller's own credentials, newest first. `token_hash` is never selected —
// it is not even granted to `authenticated` — and the audit viewer leaves the
// snapshot that holds it in the table, so no read path carries it.
export async function listWebhookCredentials(): Promise<WebhookCredentialRow[]> {
  return withUserDb(async (tx) =>
    tx
      .select({
        id: webhookCredentials.id,
        name: webhookCredentials.name,
        defaultAccountId: webhookCredentials.defaultAccountId,
        defaultCategoryId: webhookCredentials.defaultCategoryId,
        rateLimitPerMin: webhookCredentials.rateLimitPerMin,
        purpose: sql<CredentialPurpose>`${webhookCredentials.purpose}`,
        kind: sql<CredentialKind>`${webhookCredentials.kind}`,
        // A correlated subquery, so the counts ride the list's own round trip. Drizzle drops the table
        // qualifier from a column in a one-table select, so the outer key is spelled out by hand.
        deliveriesLast30Days: sql<number>`(
          select count(*)::int from ${ingestDeliveries} as d
          where d.credential_id = "webhook_credentials"."id"
            and d.created_at >= now() - interval '30 days'
        )`,
        lastUsedAt: webhookCredentials.lastUsedAt,
        revokedAt: webhookCredentials.revokedAt,
        createdAt: webhookCredentials.createdAt,
      })
      .from(webhookCredentials)
      .orderBy(desc(webhookCredentials.createdAt)),
  );
}

// Stamp the revocation; the affected-row count reports whether the owner policy
// admitted it. A resolve past this point yields no row.
export async function revokeWebhookCredential({
  id,
}: {
  id: string;
}): Promise<boolean> {
  return withUserDb(async (tx) => {
    const rows = await tx
      .update(webhookCredentials)
      .set({ revokedAt: sql`now()` })
      .where(eq(webhookCredentials.id, id))
      .returning({ id: webhookCredentials.id });

    return rows.length > 0;
  });
}

export type ResolvedWebhookCredential = {
  credentialId: string;
  ownerUserId: string;
  defaultAccountId: string | null;
  defaultCategoryId: string | null;
  throttled: boolean;
};

/**
 * The identified-system read (RNF-04): resolve a raw token to its owner and
 * defaults over the BASE `db` connection, which connects as the resolver's
 * owner role — the only role that may execute it. No user session, no
 * `withUserDb`. The resolver returns no row for an unknown or revoked token,
 * and reports `throttled` so the route alone maps it to 429.
 */
export async function resolveWebhookCredential(
  token: string,
  purpose: CredentialPurpose,
): Promise<ResolvedWebhookCredential | null> {
  // A header typed by hand (an iOS Shortcut) may keep a space after «Bearer»; a token holds none.
  const tokenHash = tokenHashOf(token.trim());

  const rows = await db.execute<{
    id: string;
    owner_user_id: string;
    default_account_id: string | null;
    default_category_id: string | null;
    throttled: boolean;
  }>(
    sql`select id, owner_user_id, default_account_id, default_category_id, throttled
      from private.resolve_webhook_credential(${tokenHash}, ${purpose})`,
  );

  const row = rows[0];
  if (!row) return null;

  return {
    credentialId: row.id,
    ownerUserId: row.owner_user_id,
    defaultAccountId: row.default_account_id,
    defaultCategoryId: row.default_category_id,
    throttled: row.throttled,
  };
}

// The newest live «Correos del banco» key of the person, and only theirs: the filter names the owner, not the policy alone.
function newestBankEmailsKey(tx: Transaction, ownerUserId: string) {
  return tx
    .select({
      credentialId: webhookCredentials.id,
      defaultAccountId: webhookCredentials.defaultAccountId,
      defaultCategoryId: webhookCredentials.defaultCategoryId,
    })
    .from(webhookCredentials)
    .where(
      and(
        eq(webhookCredentials.ownerUserId, ownerUserId),
        eq(webhookCredentials.purpose, "ingest"),
        eq(webhookCredentials.kind, "bank_emails"),
        isNull(webhookCredentials.revokedAt),
      ),
    )
    .orderBy(desc(webhookCredentials.createdAt))
    .limit(1);
}

/**
 * The key a signed-in person's forwarded email lands through (RF-369): their newest live «Correos del banco» key, so
 * its defaults hold, or a «Nexus» one minted on first use whose bearer nothing ever holds. Not throttled, as a token
 * is not at /mcp (RF-366). Null for a person who never opened HomeFund: no `app_users` row to own a key.
 */
export async function sessionIngestCredential(ownerUserId: string): Promise<ResolvedWebhookCredential | null> {
  const key = await withImpersonatedDb(ownerUserId, async (tx) => {
    const [found] = await newestBankEmailsKey(tx, ownerUserId);
    if (found) return found;
    // Two first posts at once mint one key: the second waits here, then finds the first's.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`session-ingest:${ownerUserId}`}, 0))`);
    const [raced] = await newestBankEmailsKey(tx, ownerUserId);
    if (raced) return raced;
    const [minted] = await insertRow(
      tx,
      webhookCredentials,
      {
        name: "Nexus",
        tokenHash: tokenHashOf(randomBytes(32).toString("base64url")),
        purpose: "ingest",
        kind: "bank_emails",
      },
      {
        returning: {
          credentialId: webhookCredentials.id,
          defaultAccountId: webhookCredentials.defaultAccountId,
          defaultCategoryId: webhookCredentials.defaultCategoryId,
        },
      },
    );
    return minted;
  }).catch((error: unknown) => {
    if (pgErrorCode(error) === "23503") return null;
    throw error;
  });

  return key && { ...key, ownerUserId, throttled: false };
}

// What the issue form offers as a credential's fallbacks (RF-86).
export type WebhookCredentialOptions = {
  groupName: string | null;
  accounts: { id: string; name: string; scope: "personal" | "group" }[];
  categories: {
    id: string;
    name: string;
    kind: "income" | "expense";
    scope: ScopedCategoryNode["scope"];
  }[];
};

// A node and its children as flat pickable rows; a child inherits the node's kind,
// which the payload's `direction` has to be able to match; it inherits the scope too.
function flattenCategories(nodes: ScopedCategoryNode[]): WebhookCredentialOptions["categories"] {
  return nodes
    .flatMap((node) => [
      { id: node.id, name: node.name, kind: node.kind, scope: node.scope },
      ...node.children.map((child) => ({
        id: child.id,
        name: child.name,
        kind: node.kind,
        scope: node.scope,
      })),
    ])
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The defaults an issue form may offer, in one fan-out. Both category scopes come
 * back from one statement, the caller's group resolved inside it, so nothing is
 * chained ahead of the fan-out and a personal-only caller pays no group read.
 *
 * The account list is narrowed to what an ingest under this owner could write:
 * their own personal accounts and the group's shared ones. Another member's
 * personal account is dropped because a default pointing there makes every
 * delivery fail. The narrowing is presentation of the policy, never the policy —
 * RLS is what actually refuses an out-of-scope write.
 */
export async function getWebhookCredentialOptions(): Promise<WebhookCredentialOptions> {
  const user = await requireUser();

  const [accounts, categories, group] = await Promise.all([
    listAccounts({ archived: false }),
    listScopedCategories(user.id),
    withUserDb((tx) => callerGroupInfo(tx, user.id)),
  ]);

  return {
    groupName: group?.name ?? null,
    accounts: accounts
      .filter(
        (account) =>
          account.ownerUserId === user.id ||
          (account.groupId !== null && account.isShared),
      )
      .map((account) => ({
        id: account.id,
        name: account.name,
        scope: account.groupId !== null ? ("group" as const) : ("personal" as const),
      })),
    categories: [
      ...flattenCategories(categories.filter((node) => node.scope === "personal")),
      ...flattenCategories(categories.filter((node) => node.scope === "group")),
    ],
  };
}
