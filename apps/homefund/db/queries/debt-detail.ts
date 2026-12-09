import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { listAccountStatements } from "@/db/queries/account-statements";
import type { AccountStatementRow } from "@/db/queries/account-statements";
import {
  getCurrentStatement,
  listPendingSettlements,
} from "@/db/queries/debt-statements";
import type {
  CurrentStatement,
  PendingSettlement,
} from "@/db/queries/debt-statements";
import { listCardDeferrals } from "@/db/queries/card-deferrals";
import type { CardDeferralRow } from "@/db/queries/card-deferrals";
import { listDeferralsForAccount } from "@/db/queries/deferrals";
import type { DeferralRow } from "@/db/queries/deferrals";
import { getUserGroup } from "@/db/queries/groups";
import { scheduleOf, schedulePaymentsSql, scheduleRowsSql } from "@/db/queries/loan-schedule";
import { listThirdPartyCredits } from "@/db/queries/third-party-credits";
import type { ThirdPartyCreditView } from "@/db/queries/third-party-credits";
import { foreignOwnerSql, ownerNameSql } from "@/db/queries/accounts";
import { accounts, debtTerms } from "@/db/schema";
import type { Account, DebtTerms } from "@/db/schema";
import { withUserDb } from "@/db/session";
import type { LoanScheduleSummary } from "@/lib/loan-schedule";
import type { PayFromAccount } from "@/lib/pocket-cover";

// One pocket of the account: the view derives a figure per currency and no
// surface sums two of them (RF-124).
export type AccountBalance = {
  currency: string;
  balanceCents: number;
  // What the pocket's movements still marked an estimate expect the issuer to
  // bill, in the currency the debt bills in; the overview's reading of it
  // (RF-123). Null while nothing is pending.
  toBillCents: number | null;
};

export type DebtDetailAccount = {
  id: string;
  name: string;
  subtype: Account["subtype"];
  institution: string | null;
  // The currency the card bills in, which the cupo, the minimum and the interest
  // are read in (RF-121).
  settlementCurrency: string;
  // The settlement pocket, the one figure the terms are measured against.
  balanceCents: number;
  // Every pocket the account holds, the settlement one first.
  balances: AccountBalance[];
  // Another member's personal debt (RF-58), named by its owner.
  foreignOwner: boolean;
  ownerName: string | null;
  archivedAt: Date | null;
};

export type DebtDetailData = {
  account: DebtDetailAccount;
  terms: DebtTerms | null;
  // The purchases a person deferred into instalments (RF-136); derived on read, none moves the balance.
  deferrals: DeferralRow[];
  // The deferrals the issuer printed on a statement (RF-258), each with what it costs a month and what paying it off saves.
  cardDeferrals: CardDeferralRow[];
  statements: AccountStatementRow[];
  currentStatement: CurrentStatement | null;
  // The foreign-currency purchases the issuer has not billed yet (RF-123).
  pendingSettlements: PendingSettlement[];
  // What the policies would admit, so the screen offers no action the database
  // would refuse.
  canWrite: boolean;
  payFrom: PayFromAccount[];
  hasGroup: boolean;
  // Set when somebody else pays this credit (RF-211); its «Me debe» account is not a source of the credit's own payment.
  thirdParty: ThirdPartyCreditView | null;
  // The payment schedule the bank printed for a loan, read against its payments (RF-264); null when it has none.
  schedule: LoanScheduleSummary | null;
  // How many payments reached the debt: a loan's term is read against it when it has no schedule (RF-287).
  paymentCount: number;
};

type AccountRead = {
  account: DebtDetailAccount;
  terms: DebtTerms | null;
  canWrite: boolean;
  payFrom: DebtDetailData["payFrom"];
  schedule: LoanScheduleSummary | null;
  paymentCount: number;
} | null;

/**
 * The liability itself in ONE round trip: its row with the balance the
 * `account_balances` view derives (RNF-07), its optional `debt_terms`, whether the
 * caller may write it, and the active asset roster a payment picks its source from
 * (RF-16) — the roster rides along as a `jsonb_agg` rather than a second read.
 * Null when the row is absent, is not a liability, or the policies did not show it.
 */
async function readAccount(accountId: string): Promise<AccountRead> {
  return withUserDb(async (tx) => {
    const [row] = await tx
      .select({
        id: accounts.id,
        name: accounts.name,
        subtype: accounts.subtype,
        institution: accounts.institution,
        archivedAt: accounts.archivedAt,
        settlementCurrency: accounts.settlementCurrency,
        balanceCents: sql<string>`b.balance_cents`,
        // Written with the column's own name, never a Drizzle column reference: a
        // reference inside a projection fragment renders bare and binds inward.
        canWrite: sql<boolean>`private.can_write_account(accounts.id)`,
        foreignOwner: foreignOwnerSql,
        ownerName: ownerNameSql,
        // Every pocket, the settlement one first: a card that buys in dollars and
        // bills in pesos holds two, and the screen names each one (RF-124).
        balances: sql<AccountBalance[]>`coalesce((
          select jsonb_agg(jsonb_build_object(
            'currency', ab.currency, 'balanceCents', ab.balance_cents,
            -- The overview's sum: a purchase leaves the card and adds, a refund
            -- enters it and takes away. The cast keeps a bigint out of a JSON
            -- number.
            'toBillCents', (
              select sum(case when t.from_account_id = accounts.id
                then t.counter_amount_cents
                else -t.counter_amount_cents end)::text
              from transactions t
              where (t.from_account_id = accounts.id or t.to_account_id = accounts.id)
                and t.currency = ab.currency
                and t.currency <> accounts.settlement_currency
                and t.counter_is_estimate
            )
          ) order by (ab.currency = accounts.settlement_currency) desc, ab.currency)
          from account_balances ab
          where ab.id = accounts.id
        ), '[]'::jsonb)`,
        // An asset pays a debt out of the currency it settles in; its other
        // pockets are not what a payment comes from (RF-16).
        payFrom: sql<DebtDetailData["payFrom"]>`coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', x.id, 'name', x.name, 'balanceCents', xb.balance_cents, 'currency', x.settlement_currency,
            -- The pockets a payment out of it may draw from (RF-249).
            'pockets', coalesce((
              select jsonb_agg(jsonb_build_object(
                'id', p.id, 'name', p.name, 'balanceCents', pb.balance_cents, 'openedOn', p.initial_balance_on::text
              ))
              from accounts p
              join account_balances pb on pb.id = p.id and pb.currency = p.settlement_currency
              where p.parent_account_id = x.id and p.archived_at is null
            ), '[]'::jsonb)
          ) order by x.name)
          from accounts x
          join account_balances xb
            on xb.id = x.id and xb.currency = x.settlement_currency
          where x.kind = 'asset' and x.archived_at is null
            and private.can_write_account(x.id)
            -- A «Me debe» is no account a payment comes from (RF-216).
            and not exists (select 1 from third_party_credits c where c.receivable_account_id = x.id)
        ), '[]'::jsonb)`,
        // The loan's schedule and what reached it ride along: no read of their own (RF-264).
        scheduleRows: scheduleRowsSql("accounts.id"),
        schedulePayments: schedulePaymentsSql("accounts.id", "accounts.settlement_currency"),
        terms: debtTerms,
      })
      .from(accounts)
      // The view derives one row per account and currency from movements, never a
      // stored column, and runs `security_invoker`: the join drops nothing the
      // account policy already showed. Bounded to the settlement pocket, or the
      // row would come back once per currency the card holds.
      .innerJoin(
        sql`account_balances b`,
        sql`b.id = ${accounts.id} and b.currency = ${accounts.settlementCurrency}`,
      )
      .leftJoin(debtTerms, eq(debtTerms.accountId, accounts.id))
      .where(and(eq(accounts.id, accountId), eq(accounts.kind, "liability")))
      .limit(1);

    if (!row) return null;

    return {
      account: {
        id: row.id,
        name: row.name,
        subtype: row.subtype,
        institution: row.institution,
        settlementCurrency: row.settlementCurrency,
        // A bigint sum arrives from the driver as a string; the ledger keeps cents a number.
        balanceCents: Number(row.balanceCents),
        balances: row.balances.map((balance) => ({
          ...balance,
          // A bigint sum arrives as text; a pocket with nothing pending stays null.
          toBillCents:
            balance.toBillCents === null ? null : Number(balance.toBillCents),
        })),
        foreignOwner: row.foreignOwner,
        ownerName: row.ownerName,
        archivedAt: row.archivedAt,
      },
      terms: row.terms,
      canWrite: row.canWrite,
      payFrom: row.payFrom,
      schedule: scheduleOf(row.scheduleRows, row.schedulePayments),
      paymentCount: row.schedulePayments.length,
    };
  });
}

/**
 * One debt's whole detail (RF-16, RF-136, RNF-09): the account with
 * its derived balance and terms, the purchases a person deferred, its closed statements, the open period's live figures, the purchases
 * still waiting for a statement (RF-123), and the roster a payment is made from.
 * Nine independent reads in ONE `Promise.all` — nothing chains.
 *
 * The statements are the closes a person recorded, each carrying the gap between
 * what it printed and what the movements derive (RF-129). None is generated here.
 *
 * Null is one shape for three refusals — absent, not a liability, or outside the
 * caller's read scope — which a route turns into `notFound()`. Every figure
 * derives except the statement snapshots, the one persisted balance figure, read
 * as stored.
 */
export async function getDebtDetail(
  accountId: string,
): Promise<DebtDetailData | null> {
  const [read, deferrals, cardDeferrals, statements, currentStatement, pendingSettlements, group, [thirdParty = null]] =
    await Promise.all([
      readAccount(accountId),
      listDeferralsForAccount(accountId),
      listCardDeferrals(accountId),
      listAccountStatements(accountId),
      getCurrentStatement(accountId),
      listPendingSettlements(accountId),
      getUserGroup(),
      listThirdPartyCredits(accountId),
    ]);

  if (read === null) return null;

  return {
    account: read.account,
    terms: read.terms,
    deferrals,
    cardDeferrals,
    statements,
    currentStatement,
    pendingSettlements,
    canWrite: read.canWrite,
    payFrom: read.payFrom,
    hasGroup: group !== null,
    thirdParty,
    schedule: read.schedule,
    paymentCount: read.paymentCount,
  };
}
