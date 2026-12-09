import assert from "node:assert/strict";
import { test } from "node:test";

import {
  averageOfActive,
  budgetPercent,
  budgetTotals,
  goalPastDue,
  CHART_PALETTE,
  categoryChartColor,
  chartColor,
  isRedish,
  dayLeftOut,
  dayNet,
  nearestLimit,
  nextDebtPayment,
  shares,
  sumByCurrency,
  topWithRest,
} from "./glance";

test("nearestLimit lists the fullest budgets first and skips a zero limit", () => {
  const rows = [
    { id: "a", limitCents: 100, spentCents: 50, currency: "COP" },
    { id: "b", limitCents: 100, spentCents: 120, currency: "COP" },
    { id: "c", limitCents: 0, spentCents: 10, currency: "COP" },
    { id: "d", limitCents: 200, spentCents: 190, currency: "COP" },
  ];
  assert.deepEqual(nearestLimit(rows, 2).map((row) => row.id), ["b", "d"]);
});

test("nextDebtPayment picks the earliest due date among debts that owe", () => {
  const next = nextDebtPayment([
    { accountId: "x", currency: "COP", owedCents: 0, minimumPaymentCents: 5, nextDueDate: "2026-11-01" },
    { accountId: "y", currency: "COP", owedCents: 9, minimumPaymentCents: 700, nextDueDate: "2026-11-10" },
    { accountId: "z", currency: "COP", owedCents: 9, minimumPaymentCents: null, nextDueDate: "2026-11-20" },
  ]);
  assert.deepEqual(
    { ...next, row: undefined },
    { accountId: "y", currency: "COP", amountCents: 700, date: "2026-11-10", row: undefined },
  );
  assert.equal(next?.row.accountId, "y");
  assert.equal(nextDebtPayment([]), null);
});

test("nextDebtPayment names the date and no figure while no minimum is known, never a zero", () => {
  const next = nextDebtPayment([
    { accountId: "z", currency: "COP", owedCents: 9, minimumPaymentCents: null, nextDueDate: "2026-12-02" },
  ]);
  assert.equal(next?.amountCents, null);
  assert.equal(next?.date, "2026-12-02");
});

test("shares always add up to 100", () => {
  for (const values of [[1, 1, 1], [5, 3, 2], [7, 7, 7, 7, 7, 7, 7], [1]]) {
    assert.equal(shares(values).reduce((a, b) => a + b, 0), 100);
  }
  assert.deepEqual(shares([0, 0]), [0, 0]);
});

test("topWithRest folds the tail into one remainder", () => {
  const { top, restCents } = topWithRest(
    [{ totalCents: 5 }, { totalCents: 40 }, { totalCents: 30 }, { totalCents: 25 }],
    2,
  );
  assert.deepEqual(top.map((row) => row.totalCents), [40, 30]);
  assert.equal(restCents, 30);
});

test("averageOfActive ignores empty months", () => {
  assert.equal(averageOfActive([0, 100, 300, 0]), 200);
  assert.equal(averageOfActive([0, 0]), null);
});

test("budgetTotals sums per currency and never across them", () => {
  const totals = budgetTotals([
    { id: "a", limitCents: 100, spentCents: 40, currency: "COP" },
    { id: "b", limitCents: 50, spentCents: 60, currency: "USD" },
    { id: "c", limitCents: 200, spentCents: 10, currency: "COP" },
  ]);
  assert.deepEqual(totals, [
    { currency: "COP", period: "monthly", limitCents: 300, spentCents: 50 },
    { currency: "USD", period: "monthly", limitCents: 50, spentCents: 60 },
  ]);
});

test("budgetTotals keeps a weekly budget out of the monthly total", () => {
  const totals = budgetTotals([
    { id: "w", limitCents: 50, spentCents: 0, currency: "COP", period: "weekly" },
    { id: "m", limitCents: 1000, spentCents: 200, currency: "COP", period: "monthly" },
  ]);
  assert.deepEqual(totals, [
    { currency: "COP", period: "monthly", limitCents: 1000, spentCents: 200 },
    { currency: "COP", period: "weekly", limitCents: 50, spentCents: 0 },
  ]);
});

test("goalPastDue is a missed date with the target unmet, never a reached goal or one with no date", () => {
  assert.equal(goalPastDue({ targetDate: "2026-10-09", reachedTarget: false }, "2026-12-09"), true);
  assert.equal(goalPastDue({ targetDate: "2026-10-09", reachedTarget: true }, "2026-12-09"), false);
  assert.equal(goalPastDue({ targetDate: null, reachedTarget: false }, "2026-12-09"), false);
  assert.equal(goalPastDue({ targetDate: "2026-12-09", reachedTarget: false }, "2026-12-09"), false);
});

test("dayNet counts income and expense only, per currency", () => {
  const row = (kind: string, amountCents: number, reconciliationId: string | null = null, currency = "COP") => ({
    kind, currency, amountCents, reconciliationId,
  });
  assert.deepEqual(
    dayNet([row("income", 500), row("expense", 200), row("transfer", 999), row("expense", 50, "r1")]),
    [["COP", 300]],
  );
  assert.deepEqual(dayNet([]), []);
});

test("dayLeftOut sums what moved between own accounts, which dayNet never counts", () => {
  const row = (kind: string, amountCents: number, reconciliationId: string | null = null, currency = "COP") => ({
    kind, currency, amountCents, reconciliationId,
  });
  assert.deepEqual(
    dayLeftOut([row("expense", 200), row("transfer", 999), row("transfer", 1), row("transfer", 5, "r1"), row("transfer", 7, null, "USD")]),
    [["COP", 1000], ["USD", 7]],
  );
  assert.deepEqual(dayLeftOut([row("income", 500)]), []);
});

test("chartColor is stable per key and stays inside the palette", () => {
  assert.equal(chartColor("abc"), chartColor("abc"));
  for (const key of ["a", "b", "Arriendo", "0b5f6a52-6f3b-4c4b-9f64-8c1f0f1d7a11"]) {
    assert.ok((CHART_PALETTE as readonly string[]).includes(chartColor(key)));
  }
});

test("a stored colour is kept on a chart unless it is red", () => {
  assert.equal(categoryChartColor("#22C55E", "k"), "#22C55E");
  assert.equal(categoryChartColor(null, "k"), chartColor("k"));
  assert.equal(categoryChartColor("#DC2626", "k"), chartColor("k"));
  assert.equal(categoryChartColor("#E11D48", "k"), chartColor("k"));
  assert.equal(isRedish("#DC2626"), true);
  assert.equal(isRedish("#F97316"), false);
  assert.equal(isRedish("#64748B"), false);
});

test("sumByCurrency keeps first-seen order and never adds two currencies", () => {
  assert.deepEqual(
    sumByCurrency([["COP", 1], ["USD", 2], ["COP", 3]], ([currency, n]) => [currency as string, [n as number]]),
    [["COP", [4]], ["USD", [2]]],
  );
});

test("budgetPercent rounds half up in integer math and reads a no-limit budget by whether anything was spent", () => {
  assert.equal(budgetPercent(1, 3), 33);
  assert.equal(budgetPercent(2, 3), 67);
  assert.equal(budgetPercent(1, 8), 13);
  assert.equal(budgetPercent(145, 1000), 15);
  assert.equal(budgetPercent(250, 100), 250);
  assert.equal(budgetPercent(0, 100), 0);
  assert.equal(budgetPercent(5, 0), 100);
  assert.equal(budgetPercent(0, 0), 0);
});

test("nextDebtPayment leaves out a card whose minimum is paid unless the caller counts its total", () => {
  const card = {
    accountId: "visa",
    currency: "COP",
    owedCents: 500,
    minimumPaymentCents: 50,
    totalDueCents: 400,
    minimumPaid: true,
    nextDueDate: "2027-01-05",
  };
  assert.equal(nextDebtPayment([card]), null);
  const next = nextDebtPayment([card], { countMinimumPaid: true });
  assert.equal(next?.accountId, "visa");
  assert.equal(next?.amountCents, 400);
  assert.equal(next?.date, "2027-01-05");
});
