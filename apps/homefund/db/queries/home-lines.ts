import "server-only";

import { sql } from "drizzle-orm";

import { listReconcileAges } from "@/db/queries/account-reconciliations";
import { listAccounts } from "@/db/queries/accounts";
import { listBudgetsWithStatus } from "@/db/queries/budgets";
import { countInboxPending } from "@/db/queries/ingest-review";
import { getMonthReview, getMonthReviewPending } from "@/db/queries/month-review";
import { listRecurringRules } from "@/db/queries/recurring-rules";
import { listGoalsWithProgress } from "@/db/queries/savings-goals";
import { minimumPaidSql, paidSince, periodStartSql } from "@/db/queries/debt-minimum";
import { listPlannedPayments } from "@/db/queries/planned-payments";
import { scheduleOf, scheduleRowsSql, schedulePaymentsSql, type RawPayment, type RawRow } from "@/db/queries/loan-schedule";
import { withUserDb } from "@/db/session";
import { addCivilDays, currentMonthRange, monthRange, nextDayOfMonthOnOrAfter, todayInBogota } from "@/lib/dates";
import { fixItems, type FixItem, type ShortLoan } from "@/lib/fund/home-lines";
import type { UpcomingCardDebt, UpcomingLoanDebt } from "@/lib/fund/upcoming";
import { isStale } from "@/lib/reconcile-age";

// One card this month: what its statement asks, or null while no statement of this month is registered.
export type ToPayCard = {
  accountId: string;
  currency: string;
  totalCents: number | null;
  minimumCents: number | null;
  // Null while the card has neither a statement of this month nor a payment day to name.
  dueDate: string | null;
};

export type ToPayPayment = {
  id: string;
  description: string | null;
  currency: string;
  amountCents: number;
  dueDate: string;
};

export type HomeAhead = {
  cards: ToPayCard[];
  // Each loan's next cuota when it falls due this month, a late one included.
  loans: (UpcomingLoanDebt & { dueDate: string })[];
  payments: ToPayPayment[];
  // Each run of an active repeating plan that falls in the rest of the month.
  rules: ToPayPayment[];
};

type CardRow = {
  account_id: string;
  name: string;
  currency: string;
  owed_cents: string;
  due_date: string | null;
  closing_cents: string | null;
  minimum_cents: string | null;
  payment_due_day: number | null;
  // What was paid this period covers its minimum (RF-281): the card asks nothing more this month.
  minimum_paid: boolean;
};

// Every card that still owes, with its latest statement and whether this period's minimum is paid, in one statement.
// Another member's personal card is theirs to pay (RF-58).
// `withoutTerms` also lists the card that has no terms row: it still owes, and its month asks for its extract.
function readCardRows(today: string, withoutTerms = false) {
  return withUserDb((tx) =>
    tx.execute<CardRow>(sql`
        select a.id as account_id, a.name, a.settlement_currency as currency, (-b.balance_cents)::text as owed_cents,
          ls.payment_due_date::text as due_date, ls.closing_balance_cents::text as closing_cents,
          ls.minimum_payment_cents::text as minimum_cents, dt.payment_due_day,
          ${minimumPaidSql({
            fixed: sql`dt.minimum_payment_cents`,
            pct: sql`dt.minimum_payment_pct`,
            balance: sql`b.balance_cents`,
            statementMinimum: sql`ls.minimum_payment_cents`,
            paid: sql`pp.paid`,
          })} as minimum_paid
        from accounts a
        ${sql.raw(withoutTerms ? "left join" : "join")} debt_terms dt on dt.account_id = a.id
        join account_balances b on b.id = a.id and b.currency = a.settlement_currency
        left join lateral (
          select s.cut_off_date, s.payment_due_date, s.closing_balance_cents, s.minimum_payment_cents
          from account_statements s where s.account_id = a.id order by s.cut_off_date desc limit 1
        ) ls on true
        cross join lateral (select ${periodStartSql({
          statementCutOff: sql`ls.cut_off_date`,
          cutOffDay: sql`dt.statement_cut_off_day`,
          today,
        })} as since) ps
        cross join lateral (select ${paidSince({ account: sql`a.id`, currency: sql`a.settlement_currency`, since: sql`ps.since` })} as paid) pp
        where a.kind = 'liability' and a.subtype = 'card' and a.archived_at is null and b.balance_cents < 0
          -- Another member's personal card is theirs to pay (RF-58).
          and (a.owner_user_id is null or a.owner_user_id = (select auth.uid()))
        order by a.name`),
  );
}

/**
 * What Inicio says about the month's payments, in parallel reads: each card that still owes
 * with its latest statement's total and due date, and the pending planned payments (RF-74). A statement counts only
 * while its due date falls in this month or later; an older one is not this month's, so the card asks for its extract.
 * A card whose minimum is already paid is left out (RF-281).
 */
export async function getHomeAhead(): Promise<HomeAhead> {
  const today = todayInBogota();
  const { start, endExclusive } = currentMonthRange();

  const [cardRows, pending, loanRows, ruleRows] = await Promise.all([
    readCardRows(today, true),
    listPlannedPayments({ status: "pending" }),
    readLoanRows(),
    listRecurringRules(),
  ]);

  const cards = cardRows.flatMap((row): ToPayCard[] => {
    // A card whose minimum is paid asks nothing more this month: the line leaves it out.
    if (row.minimum_paid) return [];
    const counts = row.due_date !== null && row.due_date >= start;
    const dueDate = counts
      ? row.due_date
      : row.payment_due_day === null
        ? null
        : nextDayOfMonthOnOrAfter(row.payment_due_day, today);
    if (dueDate !== null && dueDate >= endExclusive) return [];

    if (!counts) {
      return [{ accountId: row.account_id, currency: row.currency, totalCents: null, minimumCents: null, dueDate }];
    }
    // A statement is never asked for more than the card owes today.
    const total = Math.min(-Number(row.closing_cents), Number(row.owed_cents));
    if (total <= 0) return [];
    const minimum = row.minimum_cents === null ? null : Number(row.minimum_cents);
    return [
      {
        accountId: row.account_id,
        currency: row.currency,
        totalCents: total,
        minimumCents: minimum !== null && minimum > 0 && minimum < total ? minimum : null,
        dueDate: dueDate as string,
      },
    ];
  });

  const mine = pending.filter((payment) => !payment.foreignOwner);
  const view = (payment: (typeof mine)[number]): ToPayPayment => ({
    id: payment.id,
    description: payment.description,
    currency: payment.currency,
    amountCents: payment.amountCents,
    dueDate: payment.dueDate,
  });
  // A payment into another account is a transfer, the card's own among them: the card line already counts it.
  const outgoing = mine.filter((payment) => payment.fromAccountId !== null && payment.toAccountId === null);

  // A plan that leaves an account and lands in none is a bill; a weekly one runs several times in the month.
  const rules = ruleRows
    .filter((rule) => rule.isActive && !rule.foreignOwner && rule.fromAccountId !== null && rule.toAccountId === null)
    .flatMap((rule) => runsBefore(rule, endExclusive).map((dueDate): ToPayPayment => ({
      id: `${rule.id}:${dueDate}`,
      description: rule.description,
      currency: rule.currency,
      amountCents: rule.amountCents,
      dueDate,
    })))
    .filter((run) => run.dueDate >= today);

  return {
    cards,
    loans: instalmentsOf(loanRows, today, endExclusive).filter((loan) => loan.dueDate < endExclusive),
    payments: outgoing.filter((payment) => payment.dueDate < endExclusive).map(view),
    rules,
  };
}

// The days a plan runs on before `endExclusive`: its next run and, for a weekly one, each week after it.
function runsBefore(rule: { frequency: string; intervalN: number; nextRunOn: string; endsOn: string | null }, endExclusive: string): string[] {
  const runs: string[] = [];
  const step = rule.frequency === "weekly" ? 7 * rule.intervalN : null;
  let day = rule.nextRunOn;
  while (day < endExclusive && (rule.endsOn === null || day <= rule.endsOn)) {
    runs.push(day);
    if (step === null) break;
    day = addCivilDays(day, step);
  }
  return runs;
}

type LoanRow = {
  id: string;
  name: string;
  currency: string;
  minimum_cents: string | null;
  payment_due_day: number | null;
  rows: RawRow[];
  payments: RawPayment[];
};

// The loans that still owe, with their terms and their schedule against what was paid, in one statement.
function readLoanRows() {
  return withUserDb((tx) =>
    tx.execute<LoanRow>(sql`
        select a.id, a.name, a.settlement_currency as currency, dt.minimum_payment_cents::text as minimum_cents,
          dt.payment_due_day, ${scheduleRowsSql("a.id")} as rows,
          ${schedulePaymentsSql("a.id", "a.settlement_currency")} as payments
        from accounts a
        join account_balances b on b.id = a.id and b.currency = a.settlement_currency
        left join debt_terms dt on dt.account_id = a.id
        where a.kind = 'liability' and a.subtype = 'loan' and a.archived_at is null and b.balance_cents < 0
          and (a.owner_user_id is null or a.owner_user_id = (select auth.uid()))
        order by a.name`),
  );
}

export type UpcomingDebts = {
  cards: (UpcomingCardDebt & { dueDate: string })[];
  loans: (UpcomingLoanDebt & { dueDate: string })[];
};

// Each loan's next cuota: the first its schedule has not paid in full, less what already landed on it; with no
// schedule, the cuota and day its terms name. A loan with no day to name is left out.
// With `before`, every cuota unpaid in full that falls due before that day, a late one included: a loan can owe
// two in one month, and the month's figure counts each.
function instalmentsOf(loanRows: LoanRow[], today: string, before?: string): UpcomingDebts["loans"] {
  return loanRows.flatMap((row): UpcomingDebts["loans"] => {
    const base = { accountId: row.id, name: row.name, currency: row.currency };
    const schedule = scheduleOf(row.rows, row.payments);
    if (schedule !== null && before !== undefined) {
      return schedule.rows
        .filter((cuota) => cuota.state !== "paid" && cuota.dueOn < before)
        .map((cuota) => ({
          ...base,
          dueDate: cuota.dueOn,
          amountCents: cuota.totalCents - cuota.paidCents,
          number: cuota.number,
          count: schedule.count,
        }));
    }
    if (schedule !== null) {
      const { next } = schedule;
      if (next === null) return [];
      return [
        { ...base, dueDate: next.dueOn, amountCents: next.totalCents - next.paidCents, number: next.number, count: schedule.count },
      ];
    }
    if (row.minimum_cents === null || row.payment_due_day === null) return [];
    return [
      {
        ...base,
        dueDate: nextDayOfMonthOnOrAfter(row.payment_due_day, today),
        amountCents: Number(row.minimum_cents),
        number: null,
        count: null,
      },
    ];
  });
}

/**
 * Each debt's next payment for «Lo que viene», in two parallel reads. A card that still owes asks its latest
 * statement's total on the statement's due day, and its minimum while that is not paid; a statement older than
 * this month is not this month's, so the card says its extract is missing and takes its own payment day. A loan that
 * still owes asks the first cuota its schedule has not paid in full, less what already landed on it; with no schedule,
 * the cuota and day its terms name. A debt with no day to name is left out.
 */
export async function getUpcomingDebts(): Promise<UpcomingDebts> {
  const today = todayInBogota();
  const { start } = currentMonthRange();

  const [cardRows, loanRows] = await Promise.all([
    readCardRows(today),
    readLoanRows(),
  ]);

  const cards = cardRows.flatMap((row): UpcomingDebts["cards"] => {
    const counts = row.due_date !== null && row.due_date >= start;
    const dueDate = counts
      ? row.due_date
      : row.payment_due_day === null
        ? null
        : nextDayOfMonthOnOrAfter(row.payment_due_day, today);
    if (dueDate === null) return [];

    const base = { accountId: row.account_id, name: row.name, currency: row.currency, dueDate, minimumPaid: row.minimum_paid };
    if (!counts) return [{ ...base, totalCents: null, minimumCents: null }];
    const total = Math.min(-Number(row.closing_cents), Number(row.owed_cents));
    if (total <= 0) return [];
    const minimum = row.minimum_cents === null ? null : Number(row.minimum_cents);
    return [{ ...base, totalCents: total, minimumCents: !row.minimum_paid && minimum !== null && minimum > 0 && minimum < total ? minimum : null }];
  });

  const loans = instalmentsOf(loanRows, today);

  return { cards, loans };
}

/**
 * The loans whose cuotas were paid short: a day behind us and something paid, but not the cuota (RF-264). One statement
 * for every loan that carries a schedule, read against its payments.
 */
export async function listShortInstalments(): Promise<ShortLoan[]> {
  const today = todayInBogota();
  const loans = await withUserDb((tx) =>
    tx.execute<{ id: string; name: string; currency: string; rows: RawRow[]; payments: RawPayment[] }>(sql`
      select a.id, a.name, a.settlement_currency as currency,
        ${scheduleRowsSql("a.id")} as rows,
        ${schedulePaymentsSql("a.id", "a.settlement_currency")} as payments
      from accounts a
      where a.kind = 'liability' and a.subtype = 'loan' and a.archived_at is null
        and (a.owner_user_id is null or a.owner_user_id = (select auth.uid()))
        and exists (select 1 from loan_schedule_rows r where r.account_id = a.id)
      order by a.name`),
  );

  return loans.flatMap((loan) => {
    const short = (scheduleOf(loan.rows, loan.payments)?.rows ?? []).filter(
      (row) => row.overdue && row.paidCents > 0 && row.dueOn < today,
    );
    if (short.length === 0) return [];
    return [
      {
        accountId: loan.id,
        name: loan.name,
        currency: loan.currency,
        count: short.length,
        shortCents: short.reduce((sum, row) => sum + (row.totalCents - row.paidCents), 0),
      },
    ];
  });
}

export type MonthAdjustment = { accountName: string; currency: string; cents: number };

/**
 * The month's «Ajuste por cuadre» account by account, signed: + into the account, − out of it (RF-138). An account
 * whose adjustments cancel is left out. One read, the rows the month's total is the sum of.
 */
export async function listMonthAdjustments(range: { start: string; endExclusive: string }): Promise<MonthAdjustment[]> {
  const rows = await withUserDb((tx) =>
    tx.execute<{ name: string; currency: string; cents: string }>(sql`
      select a.name, t.currency,
        sum(case when t.to_account_id is not null then t.amount_cents else -t.amount_cents end)::text as cents
      from transactions t
      join accounts a on a.id = coalesce(t.to_account_id, t.from_account_id)
      where t.reconciliation_id is not null
        and t.occurred_at >= ${range.start} and t.occurred_at < ${range.endExclusive}
      group by a.id, a.name, t.currency
      having sum(case when t.to_account_id is not null then t.amount_cents else -t.amount_cents end) <> 0
      order by a.name, t.currency`),
  );
  return rows.map((row) => ({ accountName: row.name, currency: row.currency, cents: Number(row.cents) }));
}

export type RepeatedCharge = {
  categoryId: string;
  categoryName: string;
  description: string | null;
  currency: string;
  // The automatic charge's figure, and how many charges of that category, account and size the month holds.
  amountCents: number;
  count: number;
};

/**
 * The charges a repeating plan generated that a person had already written: in the range, an expense from a plan
 * still waiting to be confirmed beside another expense of the same account and category, within 10 % of its figure
 * (a double rent). One read; confirming the generated one dismisses it.
 */
export async function listRepeatedCharges(range: { start: string; endExclusive: string }): Promise<RepeatedCharge[]> {
  const rows = await withUserDb((tx) =>
    tx.execute<{
      category_id: string;
      category_name: string;
      description: string | null;
      currency: string;
      amount_cents: string;
      others: number;
    }>(sql`
      select sg.category_id, c.name as category_name, g.description, g.currency, g.amount_cents::text,
        count(distinct x.id)::int as others
      from transactions g
      join transaction_splits sg on sg.transaction_id = g.id
      join categories c on c.id = sg.category_id
      join transactions x on x.id <> g.id and x.kind = 'expense' and x.reconciliation_id is null and x.recurring_rule_id is null
        and x.currency = g.currency and x.from_account_id = g.from_account_id
        and x.occurred_at >= ${range.start} and x.occurred_at < ${range.endExclusive}
        and x.amount_cents * 10 between g.amount_cents * 9 and g.amount_cents * 11
      join transaction_splits sx on sx.transaction_id = x.id and sx.category_id = sg.category_id
      where g.kind = 'expense' and g.recurring_rule_id is not null and g.reviewed_at is null
        and g.occurred_at >= ${range.start} and g.occurred_at < ${range.endExclusive}
      group by g.id, sg.category_id, c.name
      order by g.amount_cents desc`),
  );
  return rows.map((row) => ({
    categoryId: row.category_id,
    categoryName: row.category_name,
    description: row.description,
    currency: row.currency,
    amountCents: Number(row.amount_cents),
    count: row.others + 1,
  }));
}

/** Generated movements of the range still waiting for a person to confirm them. */
async function countUnconfirmedIn(range: { start: string; endExclusive: string }): Promise<number> {
  const [row] = await withUserDb((tx) =>
    tx.execute<{ count: number }>(sql`
      select count(*)::int as count from transactions t
      where t.recurring_rule_id is not null and t.reviewed_at is null
        and t.occurred_at >= ${range.start} and t.occurred_at < ${range.endExclusive}`),
  );
  return row?.count ?? 0;
}

/**
 * What stands out in a month, for «Reportes»: the month's own (a charge repeated, automatic movements to confirm
 * and the movements its four rules flag) and, for the current month, what is odd right now (accounts, Bandeja, cuotas
 * paid short, overdue payments, budgets and goals). `items` is the list; `review` the flagged movements.
 */
export async function getMonthStandouts(month: string): Promise<{ items: FixItem[]; review: Awaited<ReturnType<typeof getMonthReview>> }> {
  const today = todayInBogota();
  const range = monthRange(`${month}-01`);
  const isCurrent = month === today.slice(0, 7);

  const [repeated, unconfirmed, review, now] = await Promise.all([
    listRepeatedCharges(range),
    countUnconfirmedIn(range),
    getMonthReview(month),
    isCurrent
      ? Promise.all([
          listAccounts({ archived: false }),
          countInboxPending(),
          listReconcileAges(),
          listShortInstalments(),
          listBudgetsWithStatus(),
          listGoalsWithProgress(),
          listPlannedPayments({ status: "pending" }),
          // Last month's unmarked items: the line that opens Reportes on that month (RF-330).
          getMonthReviewPending(),
        ])
      : null,
  ]);

  const [accounts, inboxCount, ages, shortLoans, budgets, goals, pending, lastReview] =
    now ?? [[], 0, [], [], [], [], [], null];
  const latePayments = pending
    .filter((payment) => !payment.foreignOwner && payment.fromAccountId !== null && payment.toAccountId === null && payment.dueDate < today)
    .map((payment) => ({
      id: payment.id,
      name: payment.description,
      amountCents: payment.amountCents,
      dueOn: payment.dueDate,
      currency: payment.currency,
    }));

  return {
    review,
    items: fixItems({
      // Another member's personal account, budget and goal are theirs to fix (RF-58).
      accounts: accounts.filter((account) => !account.foreignOwner),
      inboxCount,
      shortLoans,
      staleCount: ages.filter((row) => isStale(row, today)).length,
      latePayments,
      budgets: budgets.filter((budget) => !budget.foreignOwner),
      goals: goals.filter((goal) => !goal.foreignOwner),
      autoCount: unconfirmed,
      autoRange: range,
      repeated: repeated.map((one) => ({ ...one, month })),
      review: lastReview,
      today,
    }),
  };
}
