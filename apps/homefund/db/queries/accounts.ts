import "server-only";

import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { ownerColumns } from "@/db/queries/owner-columns";
import { insertRow } from "@/db/insert-row";
import { accounts, debtTerms, groupMembers } from "@/db/schema";
import type { Account } from "@/db/schema";
import type { Transaction } from "@/db/session";
import { withUserDb, withUserDbOrTx } from "@/db/session";
import type { CurrencyCode } from "@/lib/currency";
import { pgConstraintName, pgErrorCode } from "@/lib/db-error";
import { ActionError } from "@/lib/errors";
import { insertTransaction } from "@/db/queries/transactions";

type AccountKind = Account["kind"];
type AccountSubtype = Account["subtype"];

export type AccountRow = {
  id: string;
  name: string;
  kind: AccountKind;
  subtype: AccountSubtype;
  institution: string | null;
  lastFour?: string | null;
  ownerUserId: string | null;
  groupId: string | null;
  isShared: boolean;
  // The account this one is a pocket of (RF-173); null for an account of its own.
  parentAccountId?: string | null;
  // The fund member who holds this account (RF-181), with their name; both null for an account of everyone.
  holderMemberId?: string | null;
  holderName?: string | null;
  settlementCurrency: CurrencyCode;
  // A card's total cupo (RF-322), null when it has none or the account is no card; absent on the rows `cash.ts` builds.
  creditLimitCents?: number | null;
  initialBalanceCents: number;
  initialBalanceOn: string;
  // One balance per currency the account holds, its settlement currency first
  // (RF-121, RF-124). No caller adds two of them together.
  balances: { currency: CurrencyCode; balanceCents: number }[];
  // The «Me debe» of a credit somebody else pays (RF-216): an asset the ledger keeps and no list offers. Absent on
  // the rows `cash.ts` builds, which never read one.
  internal?: boolean;
  // Who the credit is for, on the hidden «Me debe» alone: the name a list says instead of the account's.
  internalPersonName?: string | null;
  // On the hidden «Me debe» alone: what the payer owes in the credit's currency, the capital the credit still owes
  // (RF-301), which is the figure a total counts in place of this account's own bookkeeping balance.
  internalOwesCents?: number | null;
  // Set on a credit somebody else pays: who pays it and what they still owe in the credit's currency, so a list
  // names the payer without listing the receivable.
  thirdParty?: { personName: string; personOwesCents: number } | null;
  // Only on an account with live pockets: its own balances plus theirs, summed at read time per
  // currency. `balances` stays its own free part (RF-173); no total adds this twice.
  totalBalances?: { currency: CurrencyCode; balanceCents: number }[];
  // What the policies would admit on this account, so a screen offers no action
  // the database would refuse (RF-58, RF-100).
  canWrite: boolean;
  // A personal account of another member (RF-58): read-only here, and named by
  // its owner wherever it is listed. `ownerName` is null when the owner has no
  // active place in the roster.
  foreignOwner: boolean;
  ownerName: string | null;
  archivedAt: Date | null;
  // `updated_at::text` as Postgres prints it; an edit sends it back so a save after someone
  // else's is refused stale.
  // Absent on the rows `cash.ts` builds, which no form edits.
  updatedAt?: string;
};

// Every account the caller may read: their personal accounts and their group's
// (RF-58, universal read). The policy scopes the rows; ordering only groups
// personal accounts ahead of the group's, then by name. The balance and the write
// privilege ride this same statement (RNF-07, RNF-09) — the roster costs one
// round trip, as before.
export const { foreignOwner: foreignOwnerSql, ownerName: ownerNameSql } =
  ownerColumns("accounts.owner_user_id");

export type AccountNameRow = {
  id: string;
  name: string;
  settlementCurrency: CurrencyCode;
  groupId: string | null;
  archived: boolean;
};

// Who an id is, with no balances: a screen that only names accounts, archived ones too.
export async function listAccountNames(outerTx?: Transaction): Promise<AccountNameRow[]> {
  return withUserDbOrTx(outerTx, async (tx) =>
    tx
      .select({
        id: accounts.id,
        name: accounts.name,
        settlementCurrency: accounts.settlementCurrency,
        groupId: accounts.groupId,
        archived: sql<boolean>`${accounts.archivedAt} is not null`,
      })
      .from(accounts),
  );
}

// What makes an account internal (RF-216): it is the receivable of a credit somebody else pays, which the link
// derives, so a link made before this and a link made now hide the same way. Written with the column's own name,
// never a Drizzle column reference, for the reason `listAccounts` gives.
export const internalAccountSql = sql<boolean>`exists (
  select 1 from third_party_credits c where c.receivable_account_id = accounts.id)`;

// `withInternal` keeps the hidden receivables in, for a sum that must count what a payer still owes (net worth) or a
// name a movement still carries; every list a person picks from or reads leaves them out.
export async function listAccounts(
  options: { archived: boolean; withInternal?: boolean },
  outerTx?: Transaction,
): Promise<AccountRow[]> {
  // The outer references are written qualified, once each: drizzle renders an
  // embedded column bare inside a projection, and a bare `id` binds to the view
  // the subquery reads, which turns the correlation into one constant for the
  // whole result set.
  const outerId = sql`"accounts"."id"`;
  const outerCurrency = sql`"accounts"."settlement_currency"`;

  // A correlated subquery and not a join: the view answers one row per account
  // AND currency (RF-121), so a join would return the account once per currency
  // it holds. `::text` keeps a bigint out of a JSON number.
  const balancesJson = sql<{ currency: string; balanceCents: string }[]>`coalesce((
    select jsonb_agg(
      jsonb_build_object('currency', b.currency, 'balanceCents', b.balance_cents::text)
      order by (b.currency = ${outerCurrency}) desc, b.currency
    )
    from account_balances b where b.id = ${outerId}
  ), '[]'::jsonb)`;

  return withUserDbOrTx(outerTx, async (tx) => {
    const rows = await tx
      .select({
        id: accounts.id,
        name: accounts.name,
        kind: accounts.kind,
        subtype: accounts.subtype,
        institution: accounts.institution,
        lastFour: accounts.lastFour,
        ownerUserId: accounts.ownerUserId,
        groupId: accounts.groupId,
        isShared: accounts.isShared,
        parentAccountId: accounts.parentAccountId,
        holderMemberId: accounts.holderMemberId,
        holderName: groupMembers.name,
        settlementCurrency: accounts.settlementCurrency,
        creditLimitCents: sql<
          string | null
        >`(select dt.credit_limit_cents::text from debt_terms dt
          where dt.account_id = accounts.id and accounts.kind = 'liability' and accounts.subtype = 'card')`,
        initialBalanceCents: accounts.initialBalanceCents,
        initialBalanceOn: accounts.initialBalanceOn,
        // The view derives every balance from movements, never a stored column,
        // and runs `security_invoker`: it shows what the account policy already
        // showed. An account always answers at least its settlement row, so the
        // empty fallback is the shape of the expression, not a state a row reaches.
        balances: balancesJson,
        // Written with the column's own name, never a Drizzle column reference: a
        // reference inside a projection fragment renders bare and binds inward.
        canWrite: sql<boolean>`private.can_write_account(accounts.id)`,
        foreignOwner: foreignOwnerSql,
        ownerName: ownerNameSql,
        archivedAt: accounts.archivedAt,
        updatedAt: sql<string>`accounts.updated_at::text`,
        internal: internalAccountSql,
        internalPersonName: sql<string | null>`(
          select c.person_name from third_party_credits c where c.receivable_account_id = accounts.id)`,
        internalOwesCents: sql<string | null>`(
          select greatest(0, -coalesce(lb.balance_cents, 0))::text
          from third_party_credits c
          left join account_balances lb on lb.id = c.liability_account_id and lb.currency = accounts.settlement_currency
          where c.receivable_account_id = accounts.id)`,
        // One credit, one payer: what the payer owes is the capital the credit owes, the liability's own settlement
        // balance (RF-301); the hidden receivable's balance is bookkeeping and never read here.
        thirdParty: sql<{ personName: string; personOwesCents: string } | null>`(
          select jsonb_build_object('personName', c.person_name, 'personOwesCents', greatest(0, -coalesce(lb.balance_cents, 0))::text)
          from third_party_credits c
          left join account_balances lb on lb.id = c.liability_account_id and lb.currency = accounts.settlement_currency
          where c.liability_account_id = accounts.id)`,
      })
      .from(accounts)
      .leftJoin(groupMembers, eq(groupMembers.id, accounts.holderMemberId))
      .where(
        and(
          options.archived ? isNotNull(accounts.archivedAt) : isNull(accounts.archivedAt),
          options.withInternal ? undefined : sql`not ${internalAccountSql}`,
        ),
      )
      .orderBy(desc(sql`${accounts.ownerUserId} is not null`), asc(accounts.name));

    // A bigint sum rides the aggregate as text; the ledger keeps the amount a
    // number, in the minor unit of the currency beside it.
    const listed: AccountRow[] = rows.map((row) => ({
      ...row,
      creditLimitCents: row.creditLimitCents === null ? null : Number(row.creditLimitCents),
      internalOwesCents: row.internalOwesCents === null ? null : Number(row.internalOwesCents),
      thirdParty: row.thirdParty
        ? { personName: row.thirdParty.personName, personOwesCents: Number(row.thirdParty.personOwesCents) }
        : null,
      balances: row.balances.map((balance) => ({
        currency: balance.currency,
        balanceCents: Number(balance.balanceCents),
      })),
    }));

    return nestPockets(listed);
  });
}

// A pocket follows its parent (RF-173) and the parent carries the total of both. A pocket whose
// parent is not in this list (the other tab) stands alone, so a row never vanishes.
function nestPockets(rows: AccountRow[]): AccountRow[] {
  const pockets = Map.groupBy(
    rows.filter((row) => row.parentAccountId && rows.some((p) => p.id === row.parentAccountId)),
    (row) => row.parentAccountId as string,
  );

  return rows.flatMap((row) => {
    if (row.parentAccountId && pockets.has(row.parentAccountId)) return [];
    const mine = pockets.get(row.id);
    if (!mine) return [row];

    const total = new Map(row.balances.map((balance) => [balance.currency, balance.balanceCents]));
    for (const balance of mine.flatMap((pocket) => pocket.balances)) {
      total.set(balance.currency, (total.get(balance.currency) ?? 0) + balance.balanceCents);
    }
    return [
      { ...row, totalBalances: [...total].map(([currency, balanceCents]) => ({ currency, balanceCents })) },
      ...mine,
    ];
  });
}

// Placement is XOR, mirroring the schema check: a personal account names its
// owner, a group account names its group and may be shared.
/** Whether the caller has an archived account: the Activas/Archivadas filter is drawn only when it can narrow something. */
export async function hasArchivedAccounts(): Promise<boolean> {
  return withUserDb(async (tx) => {
    const rows = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(isNotNull(accounts.archivedAt))
      .limit(1);

    return rows.length > 0;
  });
}

export type CreateAccountArgs = {
  name: string;
  kind: AccountKind;
  subtype: AccountSubtype;
  ownerUserId: string | null;
  groupId: string | null;
  isShared: boolean;
  institution: string | null;
  lastFour?: string | null;
  parentAccountId?: string | null;
  holderMemberId?: string | null;
  // The currency the account settles in, and the opening amount as an integer
  // in that currency's minor unit (RF-121, RNF-05).
  settlementCurrency: CurrencyCode;
  amountMinor: number;
  balanceOn: string;
  // A card's total cupo in minor units (RF-322); written with the account in one transaction.
  creditLimitCents?: number | null;
};

export async function createAccount(
  args: CreateAccountArgs,
): Promise<{ accountId: string }> {
  return refuseForeignHolder(() =>
    withUserDb(async (tx) => {
      if (args.parentAccountId) return insertPocket(tx, args);
      const created = await insertAccount(tx, args);
      if (args.creditLimitCents != null) {
        await insertRow(tx, debtTerms, {
          accountId: created.accountId,
          debtKind: "revolving",
          creditLimitCents: args.creditLimitCents,
        });
      }
      return created;
    }),
  );
}

/**
 * A new pocket opens empty and takes what the person sets aside from the free part of its parent by one
 * transfer dated the opening day, so the parent's total never grows (RF-296). The amount above what is free is
 * refused: the parent's own balance would go below zero and the pockets would be asked to cover it (RF-249).
 */
export async function insertPocket(
  tx: Transaction,
  args: CreateAccountArgs,
): Promise<{ accountId: string }> {
  // The insert first: the pocket trigger names a parent that cannot hold it (PK001) before any amount is judged.
  const created = await insertAccount(tx, { ...args, amountMinor: 0 });
  if (args.amountMinor === 0) return created;

  const parentId = args.parentAccountId as string;
  const [free] = await tx.execute<{ balance_cents: string | null }>(sql`
    select balance_cents from account_balances
    where id = ${parentId}::uuid and currency = ${args.settlementCurrency}
  `);
  if (args.amountMinor > Number(free?.balance_cents ?? 0))
    throw new ActionError("accounts.errors.pocketExceedsFree");

  await insertTransaction(tx, {
    fromAccountId: parentId,
    toAccountId: created.accountId,
    amountCents: args.amountMinor,
    currency: args.settlementCurrency,
    occurredAt: args.balanceOn,
    description: args.name,
    externalRef: null,
    splits: [],
    labelIds: [],
  });
  return created;
}

// RF-181: a holder that is no member of the account's fund, or a holder on a personal account, is the one
// refusal every caller (screen, import, MCP) names the same way.
async function refuseForeignHolder<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    const constraint = pgConstraintName(error);
    if (constraint === "accounts_holder_member_fk" || constraint === "accounts_holder_in_fund")
      throw new ActionError("accounts.errors.holderInvalid");
    throw error;
  }
}

// The insert body of `createAccount`: the wrapper opens the session, this runs
// the statement inside whatever transaction it is handed.
export async function insertAccount(
  tx: Transaction,
  {
    name,
    kind,
    subtype,
    ownerUserId,
    groupId,
    isShared,
    institution,
    lastFour,
    parentAccountId,
    holderMemberId,
    settlementCurrency,
    amountMinor,
    balanceOn,
  }: CreateAccountArgs,
): Promise<{ accountId: string }> {
  const [row] = await insertRow(
    tx,
    accounts,
    {
      name,
      kind,
      // Passed explicitly; `set_account_subtype` only fills an omitted one.
      subtype,
      ownerUserId,
      groupId,
      isShared,
      // A blank field means "no institution", the same as an absent one.
      institution: institution === "" ? null : institution,
      lastFour: lastFour ? lastFour : null,
      parentAccountId: parentAccountId ?? null,
      holderMemberId: holderMemberId ?? null,
      settlementCurrency,
      // A liability opens negative so net worth stays a plain sum (RNF-05). The
      // amount arrives already in this currency's minor unit and is written as
      // it came. It is cast explicitly: an untyped param leaves unary minus with
      // no single best operator, and Postgres refuses to parse the case.
      initialBalanceCents: sql`case when ${kind} = 'liability' then -${amountMinor}::bigint else ${amountMinor}::bigint end`,
      initialBalanceOn: balanceOn,
    },
    { returning: { id: accounts.id } },
  );

  return { accountId: row.id };
}

// Neither `kind` nor the owner/group pivot is in the update grant, so an edit
// only touches these fields; `is_shared` toggles whether the group may write it.
export type UpdateAccountArgs = {
  accountId: string;
  name: string;
  subtype: AccountSubtype;
  isShared: boolean;
  institution: string | null;
  lastFour?: string | null;
  parentAccountId?: string | null;
  holderMemberId?: string | null;
  settlementCurrency: CurrencyCode;
  amountMinor: number;
  balanceOn: string;
  expectedUpdatedAt?: string;
};

// Without a stamp the answer is only whether a row was written; with one it may be "stale".
export async function updateAccount(
  args: UpdateAccountArgs & { expectedUpdatedAt?: undefined },
): Promise<boolean>;
export async function updateAccount(args: UpdateAccountArgs): Promise<boolean | "stale">;
export async function updateAccount({
  accountId,
  name,
  subtype,
  isShared,
  institution,
  lastFour,
  parentAccountId,
  holderMemberId,
  settlementCurrency,
  amountMinor,
  balanceOn,
  expectedUpdatedAt,
}: UpdateAccountArgs): Promise<boolean | "stale"> {
  return refuseForeignHolder(() => withUserDb(async (tx) => {
    const rows = await tx
      .update(accounts)
      .set({
        name,
        // A bank account may become cash or the reverse; the kind holds it (RF-56).
        subtype,
        isShared,
        institution: institution === "" ? null : institution,
        lastFour: lastFour ? lastFour : null,
        // Absent leaves the placement as it is; null takes the account out of its parent.
        ...(parentAccountId === undefined ? {} : { parentAccountId }),
        // Absent leaves the holder; null returns the account to everyone (RF-181).
        ...(holderMemberId === undefined ? {} : { holderMemberId }),
        // Granted for update since 0031, so the opening amount and the unit it
        // is counted in always change together.
        settlementCurrency,
        // `kind` is immutable and absent from the grant, so it is read from
        // the row itself rather than named in this `set`. The amount is cast
        // explicitly for the same reason as in `createAccount`.
        initialBalanceCents: sql`case when ${accounts.kind} = 'liability' then -${amountMinor}::bigint else ${amountMinor}::bigint end`,
        initialBalanceOn: balanceOn,
      })
      .where(
        and(
          eq(accounts.id, accountId),
          // Compared as text: a JS Date would drop the microseconds (docs/TRAPS.md).
          expectedUpdatedAt
            ? sql`${accounts.updatedAt} = ${expectedUpdatedAt}::text::timestamptz`
            : undefined,
        ),
      )
      .returning({ id: accounts.id });

    if (rows.length > 0) return true;
    if (!expectedUpdatedAt) return false;

    // Only a refused write pays for this: a readable row means the stamp moved.
    const [row] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);
    return row ? "stale" : false;
  }));
}

// RF-61, RF-180: a personal account becomes the group's in one statement, with its movements,
// pockets and balance. No group id crosses the boundary — `private.hand_account_to_group`
// reads auth.uid() and takes the caller's own group. `AccountRow` is unchanged: the next
// `listAccounts` reads the new placement. A refusal is thrown as an `ActionError` with its catalogue key.
export async function handAccountToGroup({
  accountId,
}: {
  accountId: string;
}): Promise<boolean> {
  try {
    return await withUserDb(async (tx) => {
      const rows = await tx.execute<{ ok: boolean }>(
        sql`select private.hand_account_to_group(${accountId}) as ok`,
      );

      return rows[0]?.ok === true;
    });
  } catch (error) {
    const key = moveRefusalKey(error);
    if (key) throw new ActionError(key);
    throw error;
  }
}

// What each refusal of the move means to the person (RF-180); null for an error that is not one of them.
// A 23505 is an `external_ref` the fund already uses: the account's own, or that of a movement or rule it carries.
function moveRefusalKey(error: unknown): string | null {
  const code = pgErrorCode(error);
  if (code === "MV001") return "accounts.errors.moveCategories";
  if (code === "MV002") return "accounts.errors.moveLabels";
  if (code === "MV003") return "accounts.errors.moveBudgetsGoals";
  if (code === "MV004") return "accounts.errors.movePocket";
  if (code === "MV005") return "accounts.errors.moveNoFund";
  if (code === "MV006") return "accounts.errors.moveNotYours";
  if (code === "MV007") return "accounts.errors.moveAlready";
  if (code === "MV008") return "accounts.errors.moveArchived";
  if (code === "MV009") return "accounts.errors.moveSecondCash";
  if (code === "23505") {
    const constraint = pgConstraintName(error) ?? "";
    if (constraint.startsWith("accounts_")) return "errors.accountRefTaken";
    if (constraint.startsWith("transactions_") || constraint.startsWith("recurring_rules_")) return "accounts.errors.moveMovementRef";
  }
  return null;
}

export async function archiveAccount({
  accountId,
}: {
  accountId: string;
}): Promise<boolean> {
  return withUserDb(async (tx) => {
    const rows = await tx
      .update(accounts)
      .set({ archivedAt: sql`now()` })
      .where(eq(accounts.id, accountId))
      .returning({ id: accounts.id });

    return rows.length > 0;
  });
}

export async function restoreAccount({
  accountId,
}: {
  accountId: string;
}): Promise<boolean> {
  return withUserDb(async (tx) => {
    const rows = await tx
      .update(accounts)
      .set({ archivedAt: null })
      .where(eq(accounts.id, accountId))
      .returning({ id: accounts.id });

    return rows.length > 0;
  });
}

export async function deleteAccount({
  accountId,
}: {
  accountId: string;
}): Promise<boolean> {
  return withUserDb(async (tx) => {
    const rows = await tx
      .delete(accounts)
      .where(eq(accounts.id, accountId))
      .returning({ id: accounts.id });

    return rows.length > 0;
  });
}
