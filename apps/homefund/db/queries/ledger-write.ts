import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { createAccount } from "@/db/queries/accounts";
import { createCategory, deleteCategory, moveCategoryLines } from "@/db/queries/categories";
import type { CategoryScope } from "@/db/queries/categories";
import { getUserGroup } from "@/db/queries/groups";
import {
  createTransaction,
  defaultMadeBy,
  deleteTransaction,
  getSettlementCurrencies,
  insertTransaction,
  listTransactions,
  makerFits,
  readContributorContext,
  ResendChangedError,
  updateTransaction,
} from "@/db/queries/transactions";
import type { PocketCover, TransactionSplitInput } from "@/db/queries/transactions";
import { requireMinor } from "@/lib/action-amounts";
import { BASE_CURRENCY, type CurrencyCode } from "@/lib/currency";
import { withUserDb } from "@/db/session";
import { pgErrorCode } from "@/lib/db-error";
import { ActionError } from "@/lib/errors";
import { parseAmount } from "@/lib/money";
import type { OpenAccountInput } from "@/lib/validation/account";
import type { createCategoryInputSchema } from "@/lib/validation/category";
import {
  type CreateTransactionInput,
  foreignSettlementCurrency,
  refineContributor,
  refineSettlement,
  type SplitFields,
  type UpdateTransactionInput,
  withPerson,
} from "@/lib/validation/transaction";

// The writes behind the forms' actions and behind `/mcp`: each takes input a Zod schema already
// parsed and throws an `ActionError` carrying a catalogue key, so both doors refuse in the same words.

// The amount and each split arrive as Zod-validated strings, already bound to
// the stored scale by the schema; turning them into integers here can only
// fail if the schema let something through it should not have, so a null
// parse is `errors.unexpected`, not a field message.
function toMinor(amount: string): number {
  const minor = parseAmount(amount);
  if (minor === null) throw new ActionError("errors.unexpected");
  return minor;
}

function toSplitMinor(splits: SplitFields[]): TransactionSplitInput[] {
  return splits.map((split) => ({
    categoryId: split.categoryId,
    amountCents: toMinor(split.amount),
    description: split.description,
  }));
}

// What a movement carries beside its own amount: the second figure, in the
// minor unit of the account that settles elsewhere, and the mark that says a
// statement has not confirmed it yet (RF-122, RF-123).
type CounterAmount = { counterAmountCents: number | null; counterIsEstimate: boolean };

/**
 * Reads the second amount in the currency the accounts declare, never the one
 * the payload claims. The read only happens when there is a second amount to
 * place: a movement in its account's own currency is the common case and pays
 * nothing for this. The rule that decides required-or-forbidden is the very
 * refinement the form runs, against the currencies read back here (RNF-10);
 * what it does not see — a foreign account whose second amount never arrived —
 * the `transactions_verify_currency` trigger refuses on its own.
 */
async function resolveCounterAmount(movement: {
  fromAccountId: string | null;
  toAccountId: string | null;
  currency?: CurrencyCode;
  counterAmount?: string | null;
  counterIsEstimate?: boolean;
}): Promise<CounterAmount> {
  const counter = movement.counterAmount?.trim() ? movement.counterAmount : null;
  if (counter === null) {
    return { counterAmountCents: null, counterIsEstimate: false };
  }

  const settlement = await getSettlementCurrencies(movement);
  const verdict = z
    .custom<typeof movement>()
    .superRefine(refineSettlement(settlement))
    .safeParse(movement);

  if (!verdict.success) throw new ActionError(verdict.error.issues[0].message);

  const foreign = foreignSettlementCurrency(
    movement.currency ?? BASE_CURRENCY,
    settlement,
  );
  if (foreign === null) throw new ActionError("errors.unexpected");

  return {
    counterAmountCents: toMinor(counter),
    counterIsEstimate: movement.counterIsEstimate ?? false,
  };
}

// «De quién» is required on an income into a fund account (RF-167). The rule is the
// refinement the form runs, against what the destination really is. An edit that sends
// nothing keeps who the movement already credits, so it is asked only when that is nobody.
export async function assertContributorGiven(
  movement: {
    fromAccountId: string | null;
    toAccountId: string | null;
    contributedByMemberId?: string | null;
  },
  transactionId?: string,
): Promise<void> {
  if (movement.fromAccountId !== null || movement.toAccountId === null) return;

  const { intoFund, stored } = await readContributorContext({
    toAccountId: movement.toAccountId,
    transactionId,
  });
  const effective = {
    ...movement,
    contributedByMemberId:
      movement.contributedByMemberId === undefined ? stored : movement.contributedByMemberId,
  };
  const verdict = z
    .custom<typeof effective>()
    .superRefine(refineContributor(intoFund))
    .safeParse(effective);

  if (!verdict.success) throw new ActionError(verdict.error.issues[0].message);
}

// «Lo hizo» must be a member of the fund the movement sits in (RF-182): said here, not left to the policy,
// whose refusal reads as «not found».
async function assertMakerFits(movement: {
  fromAccountId: string | null;
  toAccountId: string | null;
  forHousehold?: boolean;
  madeByMemberId?: string | null;
}): Promise<void> {
  if (!movement.madeByMemberId) return;
  const fits = await makerFits({
    memberId: movement.madeByMemberId,
    fromAccountId: movement.fromAccountId,
    toAccountId: movement.toAccountId,
    forHousehold: movement.forHousehold ?? false,
  });
  if (!fits) throw new ActionError("transactions.errors.madeByInvalid");
}

// `transactions_verify_currency` raises this and nothing else does: a movement
// whose currency does not agree with the accounts it names (migration `0032`).
const CURRENCY_REFUSAL = "23901";

// The scope, `kind` and `created_by` are the DB's to set, so none travels in the
// payload. 23514 is left to what it has always meant here — the split, scope and
// placement triggers, and the column checks; a denied write raises 42501, which
// reads the same as a movement that was never there — an account deleted under
// the open form lands there, since the INSERT policy runs before any foreign key.
// What is left for 23503 is a reference the row names that vanished after it was
// picked.
export function mapTransactionError(error: unknown): never {
  if (error instanceof ResendChangedError) throw new ActionError("errors.resendChanged");
  const code = pgErrorCode(error);
  if (code === "42501") throw new ActionError("errors.notFound");
  if (code === CURRENCY_REFUSAL) {
    throw new ActionError("transactions.errors.currencyMismatch");
  }
  if (code === "23514") throw new ActionError("transactions.errors.splitsScopeViolation");
  if (code === "23503") throw new ActionError("errors.referenceGone");
  throw error;
}

function mergedPerson(people: (string | null)[]): string | null {
  const named = new Set(people.filter((id) => id !== null));
  return named.size === 1 ? [...named][0] : null;
}

/**
 * Records a movement (RF-17, RF-25). Which of the two accounts is null decides
 * the kind, which the DB generates; an income or expense carries splits summing
 * to its amount, a transfer none. A resent `requestRef` answers with the movement
 * the first copy booked, and books nothing.
 */
export async function bookMovement(
  input: CreateTransactionInput,
  alsoCheck: () => Promise<void> = async () => {},
  // `awaitingCounterparty` is Claude's «I do not know the other side» (RF-133); only a one-sided movement has a side to wait for.
  // `reportPocketCovers` reads back what the pockets covered for it (RF-249).
  options: { awaitingCounterparty?: boolean; reportPocketCovers?: boolean } = {},
): Promise<{ transactionId: string; pocketCovers?: PocketCover[] }> {
  if (options.awaitingCounterparty && input.fromAccountId !== null && input.toAccountId !== null) {
    throw new ActionError("mcp.errors.awaitsNeedsOneSide");
  }
  const [, , , counter] = await Promise.all([
    alsoCheck(),
    assertContributorGiven(input),
    assertMakerFits(input),
    resolveCounterAmount(input),
  ]);

  try {
    return await createTransaction({
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountCents: toMinor(input.amount),
      currency: input.currency ?? null,
      ...counter,
      amountFromWords: input.amountFromWords ?? false,
      forHousehold: input.forHousehold ?? false,
      contributedByMemberId: input.contributedByMemberId ?? null,
      madeByMemberId: input.madeByMemberId ?? defaultMadeBy(input.fromAccountId),
      awaitingCounterparty: options.awaitingCounterparty ?? false,
      occurredAt: input.occurredAt,
      description: input.description,
      externalRef: input.externalRef ?? null,
      requestRef: input.requestRef,
      splits: toSplitMinor(input.splits),
      labelIds: withPerson(input.labelIds, input.forPersonId),
      causedByTransactionId: input.causedByTransactionId,
      reportPocketCovers: options.reportPocketCovers ?? false,
    });
  } catch (error) {
    return mapTransactionError(error);
  }
}

/**
 * Rewrites a movement's editable fields and replaces its splits and labels
 * (RF-24). A denied edit reports as no row, the same as a movement that was
 * never there, and one whose stamp someone else's save moved reports `errors.stale`.
 */
export async function reviseMovement(
  input: UpdateTransactionInput,
  alsoCheck: () => Promise<void> = async () => {},
): Promise<void> {
  // RF-156: an edit sent without the stamp its form loaded is stale, refused before any write.
  if (!input.expectedUpdatedAt) throw new ActionError("errors.stale");
  const [, , , counter] = await Promise.all([
    alsoCheck(),
    assertContributorGiven(input, input.transactionId),
    assertMakerFits(input),
    resolveCounterAmount(input),
  ]);

  let updated: Awaited<ReturnType<typeof updateTransaction>>;
  try {
    updated = await updateTransaction({
      transactionId: input.transactionId,
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountCents: toMinor(input.amount),
      currency: input.currency ?? null,
      ...counter,
      forHousehold: input.forHousehold,
      contributedByMemberId: input.contributedByMemberId,
      madeByMemberId: input.madeByMemberId,
      occurredAt: input.occurredAt,
      description: input.description,
      splits: toSplitMinor(input.splits),
      labelIds: withPerson(input.labelIds, input.forPersonId),
      // Wholesale: an edit clearing the cause sends `null`, and absent means none.
      causedByTransactionId: input.causedByTransactionId ?? null,
      expectedUpdatedAt: input.expectedUpdatedAt,
    });
  } catch (error) {
    mapTransactionError(error);
  }

  if (updated === "adjustment") throw new ActionError("errors.adjustmentReadOnly");
  if (updated === "missing") throw new ActionError("errors.notFound");
  if (updated === "stale") throw new ActionError("errors.stale");
}

// The cascade removes the splits and label joins; a false row count is a denied
// or absent movement (RF-24).
export async function dropMovement(transactionId: string): Promise<void> {
  const deleted = await deleteTransaction({ transactionId });
  if (deleted === "adjustment") throw new ActionError("errors.adjustmentReadOnly");
  if (deleted === "missing") throw new ActionError("errors.notFound");
}

/**
 * Creates an account (RF-60, RF-09, RF-10, RF-121). A personal account is owned
 * by the caller; a group account is held by their group and shared so any member
 * may write it. The amount arrives as a string the schema already read in the
 * account's own currency; parsing it again here can only fail if the schema let
 * something through it should not have.
 */
export async function openAccount(
  { amount, placement, creditLimit, ...account }: OpenAccountInput,
  userId: string,
): Promise<{ accountId: string }> {
  const amountMinor = parseAmount(amount);
  if (amountMinor === null) throw new ActionError("errors.unexpected");
  // A card's cupo travels as the same decimal string as the opening amount and is written with the account (RF-322).
  const creditLimitCents = creditLimit != null ? requireMinor(creditLimit) : null;

  // The owner/group XOR is resolved from the session, never trusted from the
  // form; a group placement without a group has nowhere to land.
  let placementFields: { ownerUserId: string | null; groupId: string | null; isShared: boolean };
  if (placement === "group") {
    const group = await getUserGroup();
    if (!group) throw new ActionError("errors.notFound");
    placementFields = { ownerUserId: null, groupId: group.id, isShared: true };
  } else {
    placementFields = { ownerUserId: userId, groupId: null, isShared: false };
  }

  try {
    return await createAccount({ ...account, ...placementFields, amountMinor, creditLimitCents });
  } catch (error) {
    // `accounts_settlement_currency_iso`: a code the picker does not offer and
    // the shape check refuses. Every other 23514 on this table is a placement
    // the form cannot express.
    if (pgErrorCode(error) === "23514") throw new ActionError("accounts.errors.currencyInvalid");
    // PK001: the parent is no live asset of this scope and currency (RF-173).
    if (pgErrorCode(error) === "PK001") throw new ActionError("accounts.errors.parentInvalid");
    throw error;
  }
}

// The trigger raises one code, 23514, for four refusals; three are
// nesting-shaped and the fourth, a kind mismatch, is the one the parent picker
// already prevents. A null parent leaves the trigger before it can raise at
// all, so that branch only guards against the trigger changing shape.
export function categoryConstraintErrorKey(parentId: string | null): string {
  return parentId ? "errors.categoryNesting" : "errors.categoryKindMismatch";
}

/**
 * Creates a category (RF-63, RF-27). Depth, kind agreement and same-scope
 * parentage are the trigger's and the composite foreign key's to enforce;
 * this only turns their shared refusal code into a sentence. The scope
 * is the caller's group when they belong to one, otherwise their personal set.
 */
export async function openCategory(
  { placement, ...input }: z.infer<typeof createCategoryInputSchema>,
  userId: string,
): Promise<{ categoryId: string }> {
  let scope: CategoryScope;
  if (placement === "personal") {
    scope = { ownerUserId: userId };
  } else {
    const group = await getUserGroup();
    if (placement === "group" && !group) throw new ActionError("errors.notFound");
    scope = group ? { groupId: group.id } : { ownerUserId: userId };
  }

  try {
    return await createCategory({ ...input, scope });
  } catch (error) {
    if (pgErrorCode(error) === "42501") throw new ActionError("errors.notLeader");
    if (pgErrorCode(error) === "23514") {
      throw new ActionError(categoryConstraintErrorKey(input.parentId));
    }
    throw error;
  }
}

/**
 * Folds several expenses or incomes of one account into one movement whose lines are theirs (RF-176):
 * an original that already has lines gives each, one without gives its single category with its own
 * description as the line's (also for a line of its own that has no name). One transaction: the new movement is written and the originals deleted
 * together or not at all. A movement a statement, a payment, a goal, a deferral, an instalment or a
 * charge it caused points to, one that caused or is a charge, one with an external reference or awaiting
 * a counterparty is refused: deleting it would drop that link (a statement's reference is what stops a
 * re-import from booking it again).
 */
export async function mergeMovements(input: {
  transactionIds: string[];
  description: string | null;
  occurredAt?: string;
}): Promise<{ transactionId: string; lines: number }> {
  const ids = [...new Set(input.transactionIds)];
  const idList = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
  if (ids.length < 2) throw new ActionError("mcp.errors.merge.count");

  try {
    return await withUserDb(async (tx) => {
      const found = await listTransactions({ ids }, { tx });
      if (found.length !== ids.length) throw new ActionError("errors.notFound");
      const [first] = found;
      if (found.some((row) => row.kind === "transfer")) throw new ActionError("mcp.errors.merge.transfer");
      const account = (row: (typeof found)[number]) => row.fromAccountId ?? row.toAccountId;
      const counters = found.filter((row) => row.counterAmountCents !== null);
      if (
        found.some(
          (row) =>
            row.kind !== first.kind ||
            account(row) !== account(first) ||
            row.currency !== first.currency ||
            row.contributedByMemberId !== first.contributedByMemberId ||
            row.madeByMemberId !== first.madeByMemberId ||
            row.forHousehold !== first.forHousehold,
        ) ||
        (counters.length > 0 && counters.length < found.length)
      ) {
        throw new ActionError("mcp.errors.merge.mixed");
      }
      const linked = await tx.execute<{ id: string }>(sql`
        select t.id from transactions t
        where t.id in (${idList})
          and (
            t.reconciliation_id is not null
            -- external_ref is the id by default and «form:» for a form; any other is a source's key
            or (t.external_ref <> t.id::text and t.external_ref not like 'form:%')
            or t.awaiting_counterparty
            or t.caused_by_transaction_id is not null
            or exists (select 1 from transactions c where c.caused_by_transaction_id = t.id)
            or exists (select 1 from transaction_sources s where s.transaction_id = t.id)
            or exists (select 1 from planned_payments p where p.settled_transaction_id = t.id)
            or exists (select 1 from goal_contributions g where g.transaction_id = t.id)
            or exists (select 1 from deferrals d where d.transaction_id = t.id)
            or exists (select 1 from installment_lines i where i.paid_transaction_id = t.id)
          )
      `);
      if (linked.length > 0) throw new ActionError("mcp.errors.merge.linked");

      const lines = found.flatMap((row) =>
        row.splits.map((split) => ({ ...split, description: split.description ?? row.description })),
      );
      const deleted = await tx.execute<{ id: string }>(sql`
        delete from transactions where id in (${idList}) returning id
      `);
      if (deleted.length !== ids.length) throw new ActionError("errors.notFound");

      const dates = found.map((row) => row.occurredAt).sort();
      const created = await insertTransaction(tx, {
        fromAccountId: first.fromAccountId,
        toAccountId: first.toAccountId,
        amountCents: found.reduce((sum, row) => sum + row.amountCents, 0),
        currency: first.currency,
        counterAmountCents: counters.length > 0 ? counters.reduce((sum, row) => sum + (row.counterAmountCents ?? 0), 0) : null,
        counterIsEstimate: found.some((row) => row.counterIsEstimate),
        forHousehold: first.forHousehold,
        contributedByMemberId: first.contributedByMemberId,
        madeByMemberId: first.madeByMemberId,
        occurredAt: input.occurredAt ?? dates[0],
        description: input.description,
        externalRef: null,
        splits: lines,
        // The merged movement is for someone only when every row that names a person names the same one.
        labelIds: withPerson(
          [...new Set(found.flatMap((row) => row.labels.map((label) => label.id)))],
          mergedPerson(found.map((row) => row.forPerson?.id ?? null)),
        ),
      });
      return { transactionId: created.transactionId, lines: lines.length };
    });
  } catch (error) {
    if (error instanceof ActionError) throw error;
    return mapTransactionError(error);
  }
}

/**
 * Puts the same labels, and optionally the same category, on every movement of an explicit list, in one
 * transaction: all or none. `labelIds` replaces each movement's labels (empty clears them); `categoryId` is
 * written only on movements of exactly one line, since a receipt's lines are not one category, and the split
 * trigger still refuses a kind or scope that disagrees. A movement an adjustment booked is refused, as an edit is.
 * Each one is rewritten as it was, which stamps a new `updated_at`.
 */
export async function relabelMovements(input: {
  transactionIds: string[];
  labelIds?: string[];
  categoryId?: string;
}): Promise<{ updated: number }> {
  const ids = [...new Set(input.transactionIds)];
  const list = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
  try {
    return await withUserDb(async (tx) => {
      const found = await listTransactions({ ids }, { tx });
      if (found.length !== ids.length) throw new ActionError("errors.notFound");
      if (found.some((row) => row.reconciliationId !== null)) throw new ActionError("errors.adjustmentReadOnly");
      if (input.categoryId !== undefined) {
        if (found.some((row) => row.splits.length !== 1)) throw new ActionError("mcp.errors.relabel.lines");
        const moved = await tx.execute<{ id: string }>(sql`
          update transaction_splits set category_id = ${input.categoryId}::uuid
          where transaction_id in (${list}) returning id`);
        if (moved.length !== ids.length) throw new ActionError("errors.notFound");
      }
      if (input.labelIds !== undefined) {
        // Only the tags are replaced: the person a movement was for (RF-242) rides the same join and stays.
        await tx.execute(sql`
          delete from transaction_labels tl using labels l
          where l.id = tl.label_id and l.kind = 'tag' and tl.transaction_id in (${list})`);
        if (input.labelIds.length > 0) {
          const pairs = ids.flatMap((id) => input.labelIds!.map((labelId) => sql`(${id}::uuid, ${labelId}::uuid)`));
          await tx.execute(sql`insert into transaction_labels (transaction_id, label_id) values ${sql.join(pairs, sql`, `)}`);
        }
      }
      const touched = await tx.execute<{ id: string }>(sql`
        update transactions set description = description where id in (${list}) returning id`);
      if (touched.length !== ids.length) throw new ActionError("errors.notFound");
      return { updated: touched.length };
    });
  } catch (error) {
    if (error instanceof ActionError) throw error;
    return mapTransactionError(error);
  }
}

/** Moves every line of one category to another of the same kind, optionally inside a date range (RF-176). */
export async function moveCategoryMovements(input: {
  fromCategoryId: string;
  toCategoryId: string;
  from?: string;
  to?: string;
  dryRun?: boolean;
  expectedCount?: number;
}): Promise<{ moved: number; dryRun: boolean }> {
  try {
    return { moved: await moveCategoryLines(input), dryRun: input.dryRun ?? false };
  } catch (error) {
    return mapTransactionError(error);
  }
}

/** Deletes a category (RF-63); one that movements or budgets still use stays. */
export async function dropCategory({ categoryId }: { categoryId: string }): Promise<void> {
  let deleted: boolean;
  try {
    deleted = await deleteCategory({ categoryId });
  } catch (error) {
    if (pgErrorCode(error) === "23503") throw new ActionError("errors.categoryInUse");
    throw error;
  }
  if (!deleted) throw new ActionError("errors.notFound");
}
