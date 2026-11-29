import "server-only";

import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  minimumPaidSql,
  minimumPaymentSql,
  paidSince,
  periodStartSql,
  totalDueSql,
  unpaidStatementMinimumSql,
} from "@/db/queries/debt-minimum";
import { scheduleOf, scheduleRowsSql, schedulePaymentsSql, type RawPayment, type RawRow } from "@/db/queries/loan-schedule";
import type { DebtTerms } from "@/db/schema";
import { withUserDb } from "@/db/session";
import type { CurrencyCode } from "@/lib/currency";
import { todayInBogota } from "@/lib/dates";

// What a debt owes in a currency it does not bill in: a purchase abroad the
// issuer has not billed yet (RF-123), which stays in the currency it was spent
// in. It travels beside the figures below and is never added to them (RF-124).
// A pocket reads by its sign: owed while it is below zero, credit while above,
// so one of the two is always 0 and neither is ever negative.
export type DebtPocket = {
  currency: CurrencyCode;
  owedCents: number;
  creditCents: number;
  // What the pocket's movements still marked an estimate expect the issuer to
  // bill, in the currency the debt bills in (RF-123): a purchase adds, a refund
  // takes away. Null while nothing is pending. Never added to the owed (RF-124).
  toBillCents: number | null;
};

function nextInstalmentOf(rows: RawRow[], payments: RawPayment[]): DebtOverviewRow["nextInstalment"] {
  const next = scheduleOf(rows, payments)?.next;
  return next ? { number: next.number, dueOn: next.dueOn, amountCents: next.totalCents - next.paidCents } : null;
}

export type DebtOverviewRow = {
  accountId: string;
  debtKind: DebtTerms["debtKind"];
  // The currency the debt bills in. The owed, the limit, the available credit,
  // the interest and the minimum below are all read in this one and no other
  // (RF-121): a credit limit is denominated in what the card settles in.
  currency: CurrencyCode;
  owedCents: number;
  // What the card holds in its holder's favour in the pocket it bills in: an
  // overpayment or a refund. It owes nothing, and it lifts the available credit.
  creditCents: number;
  creditLimitCents: number | null;
  availableCreditCents: number | null;
  monthlyInterestCents: number;
  // The fraction 0..1 the interest above is charged at, like `minimum_payment_pct`
  // reads: the screen formats it as a percentage and derives nothing.
  monthlyRatePct: number;
  // The stored effective annual fraction as text («0.285»), so a screen can show the rate the way it was typed.
  annualRate: string;
  minimumPaymentCents: number | null;
  // What was paid this period covers its minimum: the screen says so instead of asking it again.
  minimumPaid: boolean;
  // A loan's first cuota its schedule has not paid in full, with what of it is still missing; null with no schedule.
  nextInstalment: { number: number; dueOn: string; amountCents: number } | null;
  // What paying the latest statement in full asks now, or everything owed when there is no statement.
  totalDueCents: number;
  nextCutOffDate: string | null;
  nextDueDate: string | null;
  // The card's other pockets, in currency order. The screen shows them; no
  // figure above counts them.
  otherOwed: DebtPocket[];
  // The stored terms, as the form that edits them opens on (RF-286). `annualRate` and `minimumPaymentPct` are the
  // ledger's fractions, as text.
  stored: {
    // `annualRate` holds the placeholder "0" while `rateMissing` is true; read it only when it is false (RF-321).
    annualRate: string;
    rateMissing: boolean;
    fixedMinimumCents: number | null;
    minimumPaymentPct: string | null;
    statementCutOffDay: number | null;
    paymentDueDay: number | null;
    termMonths: number | null;
    creditLimitCents: number | null;
    avalCents: number | null;
  };
};

// The next date on or after `today` whose day-of-month is `dayCol`, clamped to the
// month length — the SQL twin of `nextDayOfMonthOnOrAfter`. A null day yields null:
// both month candidates come out null and the min over nulls is null.
function nextDayOfMonthOnOrAfterSql(dayCol: SQL, today: string): SQL {
  return sql`(
    select min(cand.d)
    from generate_series(
      date_trunc('month', ${today}::date),
      date_trunc('month', ${today}::date) + interval '1 month',
      interval '1 month'
    ) as mstart
    cross join lateral (
      select case when ${dayCol} is null then null else make_date(
        extract(year from mstart)::int,
        extract(month from mstart)::int,
        least(${dayCol}, extract(day from (mstart + interval '1 month - 1 day'))::int)
      ) end as d
    ) cand
    where cand.d >= ${today}::date
  )`;
}

// The to-bill figure of every liability's foreign pockets, keyed by
// `${accountId}:${currency}`: keyed by the currency alone, one card's dollar
// estimate would land on every other card's dollar pocket.
export type ToBillByPocket = Map<string, number>;

export function toBillKey(accountId: string, currency: CurrencyCode): string {
  return `${accountId}:${currency}`;
}

/**
 * Every liability that carries debt terms with its derived figures in ONE round
 * trip (RF-78, RF-79, RNF-09): owed is what the balance derived by
 * `account_balances` FOR THE POCKET THE CARD BILLS IN falls below zero, and credit
 * what it rises above; the limit rides along for the consolidated sums and
 * available credit adds that same signed pocket to it (both null with no limit),
 * so a card in credit has more than its limit to spend; the monthly interest is
 * struck on what is owed alone, at the effective twelfth-root
 * step of the annual rate, NOT the linear `rate/12`, and that step rides along as
 * a rate of its own so the screen states the percentage without dividing
 * anything; the minimum is 0 for a card that owes nothing, else the latest statement's
 * printed minimum while it is unpaid, the terms' fixed amount, or a percentage of the owed, or null. The cut-off and due dates come from the latest
 * statement's own printed dates when one exists, and from the terms' fixed days
 * otherwise (RF-131) — the same reading `getCurrentStatement` takes, so the list
 * and the detail screen never name different dates for the same debt. No figure is re-summed from a stored
 * balance, and the CALLER folds these rows into the totals — this adds no round
 * trip for them.
 *
 * The view answers one row per account AND currency since `0032`, so every
 * figure above names the settlement currency in its join: unbounded, the join
 * would return the debt once per currency it holds and each of those readings
 * would net a peso limit against a dollar balance. What the card holds in
 * another currency rides along as `otherOwed`, which nothing here adds up
 * (RF-121, RF-124).
 */
export async function getDebtOverview(): Promise<DebtOverviewRow[]> {
  return (await getDebtOverviewWithPockets()).rows;
}

/**
 * The overview above, and from the same statement the to-bill figure of every
 * liability's foreign pockets, the ones it does not list included: the debts
 * screen reads its no-terms rows' pockets off this one round trip rather than a
 * fifth one of their own.
 */
export async function getDebtOverviewWithPockets(): Promise<{
  rows: DebtOverviewRow[];
  toBillByPocket: ToBillByPocket;
}> {
  const today = todayInBogota();
  const nextCutOff = nextDayOfMonthOnOrAfterSql(sql`dt.statement_cut_off_day`, today);
  const nextDue = nextDayOfMonthOnOrAfterSql(sql`dt.payment_due_day`, today);

  // A loan with a payment schedule asks its next cuota, which «minimum paid» never answers: only a card, or a loan with
  // no schedule, has a period whose minimum is covered.
  const minimumPaid = sql<boolean>`((a.subtype = 'card' or not exists (select 1 from loan_schedule_rows r where r.account_id = b.id)) and ${minimumPaidSql({
    fixed: sql`dt.minimum_payment_cents`,
    pct: sql`dt.minimum_payment_pct`,
    balance: sql`b.settlement_cents`,
    statementMinimum: sql`s.minimum_payment_cents`,
    paid: sql`pp.paid`,
  })})`;

  return withUserDb(async (tx) => {
    const rows = await tx.execute<{
      schedule_rows: RawRow[];
      schedule_payments: RawPayment[];
      account_id: string;
      // Null on a liability with no terms.
      debt_kind: DebtTerms["debtKind"] | null;
      owed_cents: string;
      credit_cents: string;
      credit_limit_cents: string | null;
      available_credit_cents: string | null;
      monthly_interest_cents: string;
      monthly_rate_pct: string;
      minimum_paid: boolean;
      total_due_cents: string;
      minimum_payment_cents: string | null;
      annual_rate: string | null;
      fixed_minimum_cents: string | null;
      minimum_pct: string | null;
      cut_off_day: number | null;
      due_day: number | null;
      term_months: number | null;
      aval_cents: string | null;
      next_cut_off_date: string | null;
      next_due_date: string | null;
      currency: string;
      other_owed: {
        currency: string;
        owedCents: string;
        creditCents: string;
        toBillCents: string | null;
      }[];
    }>(sql`
      -- The estimates still waiting for the issuer, per account AND currency:
      -- the movement's own currency names the pocket, its second amount is in
      -- the one the debt bills in. A purchase leaves the card and adds to what
      -- is to bill; a refund enters it and takes away.
      with to_bill as (
        select
          ac.id,
          t.currency,
          sum(case when t.from_account_id = ac.id
            then t.counter_amount_cents
            else -t.counter_amount_cents end) as cents
        from accounts ac
        join transactions t
          on t.from_account_id = ac.id or t.to_account_id = ac.id
        where ac.kind = 'liability'
          and t.currency <> ac.settlement_currency
          and t.counter_is_estimate
        group by ac.id, t.currency
      ),
      -- ONE pass over the view for both readings a debt takes off it: the pocket
      -- it bills in, and the ones it does not. A correlated subselect for the
      -- second would re-run the whole aggregate once per debt (RNF-09).
      -- Grouped by the account's own key, never the view's column of that name:
      -- the settlement currency is then functionally dependent and reads
      -- unaggregated inside the two filters.
      pockets as (
        select
          ac.id,
          max(ab.balance_cents) filter (
            where ab.currency = ac.settlement_currency
          ) as settlement_cents,
          coalesce(jsonb_agg(
            jsonb_build_object(
              'currency', ab.currency,
              -- The cast keeps a bigint out of a JSON number.
              'owedCents', greatest(0, -ab.balance_cents)::text,
              'creditCents', greatest(0, ab.balance_cents)::text,
              'toBillCents', tb.cents::text
            ) order by ab.currency
          ) filter (where ab.currency <> ac.settlement_currency), '[]'::jsonb) as other_owed
        from account_balances ab
        join accounts ac on ac.id = ab.id and ac.kind = 'liability'
        left join to_bill tb on tb.id = ac.id and tb.currency = ab.currency
        group by ac.id
      )
      select
        b.id as account_id,
        dt.debt_kind,
        a.settlement_currency as currency,
        -- A liability's balance is negative while it owes (RNF-05).
        greatest(0, -b.settlement_cents) as owed_cents,
        greatest(0, b.settlement_cents) as credit_cents,
        dt.credit_limit_cents,
        -- The limit less the owed plus the credit: the limit plus the signed
        -- balance. A null limit leaves it null.
        dt.credit_limit_cents + b.settlement_cents as available_credit_cents,
        coalesce(round(greatest(0, -b.settlement_cents) * mr.monthly_rate)::bigint, 0) as monthly_interest_cents,
        coalesce(mr.monthly_rate, 0) as monthly_rate_pct,
        dt.annual_rate::text as annual_rate,
        ${totalDueSql({ balance: sql`b.settlement_cents`, statementClosing: sql`s.closing_balance_cents`, paid: sql`pp.paid` })} as total_due_cents,
        ${minimumPaid} as minimum_paid,
        ${minimumPaymentSql({
          paid: minimumPaid,
          paidCents: sql`pp.paid`,
          fixed: sql`dt.minimum_payment_cents`,
          pct: sql`dt.minimum_payment_pct`,
          balance: sql`b.settlement_cents`,
          statement: unpaidStatementMinimumSql({
            account: sql`b.id`,
            currency: sql`a.settlement_currency`,
            cutOff: sql`s.cut_off_date`,
            minimum: sql`s.minimum_payment_cents`,
          }),
        })} as minimum_payment_cents,
        case when a.subtype = 'loan' then ${scheduleRowsSql("b.id")} else '[]'::jsonb end as schedule_rows,
        case when a.subtype = 'loan' then ${schedulePaymentsSql("b.id", "a.settlement_currency")} else '[]'::jsonb end as schedule_payments,
        dt.minimum_payment_cents as fixed_minimum_cents,
        dt.minimum_payment_pct::text as minimum_pct,
        dt.statement_cut_off_day as cut_off_day,
        dt.payment_due_day as due_day,
        dt.term_months,
        dt.aval_cents,
        coalesce(s.cut_off_date, nc.next_cut_off) as next_cut_off_date,
        coalesce(s.payment_due_date, nd.next_due) as next_due_date,
        b.other_owed
      -- Every liability, terms or not: a row with no terms carries only its
      -- pockets out, for the debts screen's no-terms rows, and lists nowhere.
      from pockets b
      join accounts a on a.id = b.id
      left join debt_terms dt on dt.account_id = b.id
      -- The latest closed statement's own printed dates, when one exists
      -- (RF-131): the same row getCurrentStatement reads, so the overview and
      -- the detail screen never name different dates for the same debt.
      left join lateral (
        select s.cut_off_date, s.payment_due_date, s.minimum_payment_cents, s.closing_balance_cents
        from account_statements s
        where s.account_id = dt.account_id
        order by s.cut_off_date desc
        limit 1
      ) s on true
      cross join lateral (select ${periodStartSql({
        statementCutOff: sql`s.cut_off_date`,
        cutOffDay: sql`dt.statement_cut_off_day`,
        today,
      })} as since) ps
      cross join lateral (select ${paidSince({
        account: sql`b.id`,
        currency: sql`a.settlement_currency`,
        since: sql`ps.since`,
      })} as paid) pp
      cross join lateral (select ${nextCutOff} as next_cut_off) nc
      cross join lateral (select ${nextDue} as next_due) nd
      -- One expression for both readings, so the figure and its rate can never
      -- state different months.
      cross join lateral (select power(1 + dt.annual_rate, 1.0/12) - 1 as monthly_rate) mr
      order by a.name
    `);

    const toBillByPocket: ToBillByPocket = new Map();
    for (const row of rows) {
      for (const pocket of row.other_owed) {
        if (pocket.toBillCents === null) continue;
        toBillByPocket.set(toBillKey(row.account_id, pocket.currency), Number(pocket.toBillCents));
      }
    }

    const overview = rows.flatMap((row) => {
      // A liability with no terms carried its pockets out above and is no overview row.
      if (row.debt_kind === null) return [];

      return [
        {
          accountId: row.account_id,
          debtKind: row.debt_kind,
          currency: row.currency,
          // A bigint arrives from the driver as a string; the ledger keeps cents a number.
          owedCents: Number(row.owed_cents),
          creditCents: Number(row.credit_cents),
          creditLimitCents:
            row.credit_limit_cents === null ? null : Number(row.credit_limit_cents),
          availableCreditCents:
            row.available_credit_cents === null ? null : Number(row.available_credit_cents),
          monthlyInterestCents: Number(row.monthly_interest_cents),
          monthlyRatePct: Number(row.monthly_rate_pct),
          annualRate: row.annual_rate ?? "0",
          minimumPaid: row.minimum_paid,
          nextInstalment: nextInstalmentOf(row.schedule_rows, row.schedule_payments),
          totalDueCents: Number(row.total_due_cents),
          minimumPaymentCents:
            row.minimum_payment_cents === null ? null : Number(row.minimum_payment_cents),
          nextCutOffDate: row.next_cut_off_date,
          nextDueDate: row.next_due_date,
          stored: {
            annualRate: row.annual_rate ?? "0",
            rateMissing: row.annual_rate === null,
            fixedMinimumCents: row.fixed_minimum_cents === null ? null : Number(row.fixed_minimum_cents),
            minimumPaymentPct: row.minimum_pct,
            statementCutOffDay: row.cut_off_day,
            paymentDueDay: row.due_day,
            termMonths: row.term_months,
            creditLimitCents: row.credit_limit_cents === null ? null : Number(row.credit_limit_cents),
            avalCents: row.aval_cents === null ? null : Number(row.aval_cents),
          },
          otherOwed: row.other_owed.map((pocket) => ({
            currency: pocket.currency,
            owedCents: Number(pocket.owedCents),
            creditCents: Number(pocket.creditCents),
            toBillCents: pocket.toBillCents === null ? null : Number(pocket.toBillCents),
          })),
        },
      ];
    });

    return { rows: overview, toBillByPocket };
  });
}

export type DebtCreditTotals = {
  currency: CurrencyCode;
  availableCreditCents: number;
  creditLimitCents: number;
};

/**
 * The consolidated credit figures across exactly the liabilities that carry a
 * limit (RF-83, RF-117), ONE SET PER CURRENCY: each one's limit, and each one's
 * limit plus the signed pocket it bills in. A limit is denominated in the currency its
 * card settles in, so two cards billing in different currencies answer two sets
 * and nothing adds them (RF-124). A liability with no limit is skipped, so it
 * neither lifts a summed limit nor drags a summed available down. Folded over the
 * rows `getDebtOverview` already returned, in the pass the caller spends on the
 * other totals — no second round trip, no stored figure, integer cents throughout.
 *
 * The sets come out in currency order, so two calls on the same rows read alike.
 */
export function sumDebtCreditTotals(rows: DebtOverviewRow[]): DebtCreditTotals[] {
  const byCurrency = new Map<CurrencyCode, DebtCreditTotals>();

  for (const row of rows) {
    if (row.creditLimitCents === null) continue;

    const totals = byCurrency.get(row.currency) ?? {
      currency: row.currency,
      availableCreditCents: 0,
      creditLimitCents: 0,
    };

    byCurrency.set(row.currency, {
      currency: row.currency,
      // The statement pairs the two nulls; the fallback only satisfies the type.
      availableCreditCents:
        totals.availableCreditCents + (row.availableCreditCents ?? 0),
      creditLimitCents: totals.creditLimitCents + row.creditLimitCents,
    });
  }

  return [...byCurrency.values()].sort((left, right) =>
    left.currency.localeCompare(right.currency),
  );
}
