import "server-only";

import { eq, sql } from "drizzle-orm";

import { insertRow } from "@/db/insert-row";
import { debtTerms } from "@/db/schema";
import type { DebtTerms } from "@/db/schema";
import { withUserDb, withUserDbOrTx } from "@/db/session";
import type { Transaction } from "@/db/session";

// The debt profile of one liability account (RF-78), or null when it carries none.
// Scope is the policy's job: `withUserDb` shows only the caller's readable rows.
export async function getDebtTerms(accountId: string): Promise<DebtTerms | null> {
  return withUserDb(async (tx) => {
    const [row] = await tx
      .select()
      .from(debtTerms)
      .where(eq(debtTerms.accountId, accountId))
      .limit(1);

    return row ?? null;
  });
}

// The rate and the percentage are fractions, so they travel as decimal strings
// and cast to numeric in SQL; every cent field stays an integer. The minimum is
// a fixed amount XOR a percentage — the caller sets one and leaves the other null.
export type UpsertDebtTermsArgs = {
  accountId: string;
  debtKind: DebtTerms["debtKind"];
  // Null on a card that keeps no rate (RF-321); the schema refuses it on a loan.
  annualRate: string | null;
  minimumPaymentCents: number | null;
  minimumPaymentPct: string | null;
  // Null leaves a stored cupo as it is: a terms save never clears it (RF-322).
  creditLimitCents: number | null;
  statementCutOffDay: number | null;
  paymentDueDay: number | null;
  avalCents: number | null;
  // The loan's cuotas (RF-286). Undefined leaves the stored term alone; null clears it.
  termMonths?: number | null;
  // RF-156: the form opened on a debt with no terms, so terms found holding other values are
  // someone else's and are kept. Absent, the terms are rewritten whatever they hold.
  keepOthers?: true;
};

// The single row per account: an insert the first time, an in-place rewrite after,
// pivoting on the primary-key conflict. The boolean-less return names the account
// the policy admitted.
export async function upsertDebtTerms(
  args: UpsertDebtTermsArgs & { keepOthers?: undefined },
): Promise<{ accountId: string }>;
export async function upsertDebtTerms(args: UpsertDebtTermsArgs): Promise<{ accountId: string } | "stale">;
export async function upsertDebtTerms(
  args: UpsertDebtTermsArgs,
): Promise<{ accountId: string } | "stale"> {
  // A decimal string binds straight to a numeric column — the column type casts it.
  const writable = {
    debtKind: args.debtKind,
    annualRate: args.annualRate,
    minimumPaymentCents: args.minimumPaymentCents,
    minimumPaymentPct: args.minimumPaymentPct,
    creditLimitCents: args.creditLimitCents,
    statementCutOffDay: args.statementCutOffDay,
    paymentDueDay: args.paymentDueDay,
    avalCents: args.avalCents,
  };

  return withUserDb(async (tx) => {
    // `updated_at` is out of the SET: `debt_terms_set_timestamps` stamps it, no
    // UPDATE grant covers it, and the privilege check runs conflict or not.
    const [row] = await insertRow(
      tx,
      debtTerms,
      { accountId: args.accountId, ...writable, termMonths: args.termMonths ?? null },
      {
        onConflict: {
          target: debtTerms.accountId,
          set: {
            ...writable,
            creditLimitCents: sql`coalesce(excluded.credit_limit_cents, debt_terms.credit_limit_cents)`,
            ...(args.termMonths === undefined ? {} : { termMonths: args.termMonths }),
          },
          // Terms already holding these very values are the person's own retry, whose first
          // answer was lost on the way back; a row holding only its cupo (RF-321) has no terms yet, so it
          // admits any save that sends no other cupo. Any others are kept.
          where: !args.keepOthers
            ? undefined
            : sql`(${debtTerms.annualRate} is null and excluded.debt_kind = ${debtTerms.debtKind}
                  and ${debtTerms.minimumPaymentCents} is null and ${debtTerms.minimumPaymentPct} is null
                  and ${debtTerms.statementCutOffDay} is null and ${debtTerms.paymentDueDay} is null
                  and ${debtTerms.avalCents} is null
                  and (excluded.credit_limit_cents is null
                    or excluded.credit_limit_cents is not distinct from ${debtTerms.creditLimitCents}))
                or row(${debtTerms.debtKind}, ${debtTerms.annualRate}, ${debtTerms.minimumPaymentCents},
                    ${debtTerms.minimumPaymentPct}, ${debtTerms.creditLimitCents}, ${debtTerms.statementCutOffDay},
                    ${debtTerms.paymentDueDay}, ${debtTerms.avalCents})
                  is not distinct from row(excluded.debt_kind, excluded.annual_rate, excluded.minimum_payment_cents,
                    excluded.minimum_payment_pct, coalesce(excluded.credit_limit_cents, ${debtTerms.creditLimitCents}),
                    excluded.statement_cut_off_day, excluded.payment_due_day, excluded.aval_cents)`,
        },
        returning: { accountId: debtTerms.accountId },
      },
    );

    // Nothing returned is a conflict the stamp held back: the terms changed after the form opened.
    return row ? { accountId: row.accountId } : "stale";
  });
}

// A card's cupo alone (RF-322): the row is made with only its kind and cupo, or the stored row's cupo is the one column
// rewritten. `expected` is the cupo the form opened on, null for none; any other stored cupo, or a row that came
// or went meanwhile, answers "stale" and writes nothing. Left out, the cupo is overwritten. `before` is the cupo it
// replaced, read from the same statement's snapshot.
export async function upsertCardLimit(
  {
    accountId,
    creditLimitCents,
    expected,
  }: {
    accountId: string;
    creditLimitCents: number;
    expected?: number | null;
  },
  outerTx?: Transaction,
): Promise<{ accountId: string; before: number | null } | "stale"> {
  const stored = sql`(select dt.credit_limit_cents from debt_terms dt where dt.account_id = ${accountId}::uuid)`;
  const guard =
    expected === undefined
      ? sql`true`
      : expected === null
        ? sql`${stored} is null`
        : sql`${stored} = ${expected}::bigint`;

  // The insert's own guard reads the statement's snapshot; a save that lands between that read and the row lock is
  // caught here, against the row the update actually holds.
  const conflictGuard =
    expected === undefined
      ? sql`true`
      : sql`debt_terms.credit_limit_cents is not distinct from ${expected}::bigint`;

  return withUserDbOrTx(outerTx, async (tx) => {
    const rows = await tx.execute<{ account_id: string; before: string | null }>(sql`
      insert into debt_terms (account_id, debt_kind, credit_limit_cents)
      select ${accountId}::uuid, 'revolving', ${creditLimitCents}::bigint
      where ${guard}
      on conflict (account_id) do update set credit_limit_cents = excluded.credit_limit_cents
      where ${conflictGuard}
      returning account_id, (${stored})::text as before`);

    const [row] = rows;
    return row ? { accountId: row.account_id, before: row.before === null ? null : Number(row.before) } : "stale";
  });
}
