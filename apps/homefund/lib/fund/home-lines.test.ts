import assert from "node:assert/strict";
import { test } from "node:test";

import { fixItems, pocketCover, summarizeAccounts, type HomeAccount } from "./home-lines";

function account(over: Partial<HomeAccount> & Pick<HomeAccount, "id" | "name">, cents: number): HomeAccount {
  return {
    kind: "asset",
    subtype: "bank",
    settlementCurrency: "COP",
    balances: [{ currency: "COP", balanceCents: cents }],
    ...over,
  };
}

const savings = account({ id: "a", name: "Ahorros" }, 905_100_000);
const pocket = account({ id: "p", name: "Emergencias", parentAccountId: "a" }, -15_000_000);
const cash = account({ id: "c", name: "Efectivo", subtype: "cash" }, 12_000_000);
const card = account({ id: "v", name: "Visa", kind: "liability", subtype: "card" }, -314_880_000);
const hidden = account({ id: "j", name: "Me debe John", subtype: "receivable", internal: true }, 474_000_000);

test("what a person has is the asset rows once, a pocket with its account, and net worth is the three figures", () => {
  // The hidden «Me debe» is bookkeeping: what John owes comes in as a figure of its own, the capital his credit owes.
  const [cop] = summarizeAccounts([savings, pocket, cash, card, hidden], [{ currency: "COP", cents: 474_000_000 }]);

  assert.equal(cop.haveCents, 905_100_000 - 15_000_000 + 12_000_000);
  assert.equal(cop.owedToMeCents, 474_000_000);
  assert.equal(cop.owesCents, 314_880_000);
  assert.equal(cop.netCents, cop.haveCents + cop.owedToMeCents - cop.owesCents);
});

test("what people owe joins what is owed to the person and the net, and the hidden account's own balance counts for nothing", () => {
  const [cop] = summarizeAccounts([savings, card, hidden], [{ currency: "COP", cents: 453_269_600 }, { currency: "COP", cents: 110_000_00 }]);

  assert.equal(cop.owedToMeCents, 453_269_600 + 110_000_00);
  assert.equal(cop.netCents, cop.haveCents + cop.owedToMeCents - cop.owesCents);
});

test("two currencies are two holdings, never one sum", () => {
  const dollars = account(
    { id: "d", name: "Dólares", settlementCurrency: "USD", balances: [{ currency: "USD", balanceCents: 5_000 }] },
    5_000,
  );
  const holdings = summarizeAccounts([savings, dollars]);

  assert.deepEqual(holdings.map((holding) => holding.currency), ["COP", "USD"]);
  assert.equal(holdings[1].haveCents, 5_000);
});

test("a pocket below zero names how much it spent beyond what it held and the account it lives in", () => {
  const items = fixItems({ accounts: [savings, pocket, cash], inboxCount: 0, shortLoans: [], staleCount: 0 });

  assert.deepEqual(items, [
    { kind: "pocket", pocketName: "Emergencias", parentName: "Ahorros", shortCents: 15_000_000, currency: "COP" },
  ]);
  assert.deepEqual(pocketCover({ balanceCents: -15_000_000, parentAccountId: "a" }), { parentId: "a", cents: 15_000_000 });
  assert.equal(pocketCover({ balanceCents: 0, parentAccountId: "a" }), null);
  assert.equal(pocketCover({ balanceCents: -1, parentAccountId: null }), null);
});

test("nothing odd leaves the list empty, and every kind that exists is listed once", () => {
  assert.deepEqual(fixItems({ accounts: [savings, cash, card], inboxCount: 0, shortLoans: [], staleCount: 0 }), []);

  const kinds = fixItems({
    accounts: [account({ id: "n", name: "Nequi" }, -1_600_000), pocket, savings],
    inboxCount: 2,
    shortLoans: [{ accountId: "l", name: "Lulo", currency: "COP", count: 2, shortCents: 761_200 }],
    staleCount: 3,
  }).map((item) => item.kind);

  assert.deepEqual(kinds, ["negative", "pocket", "inbox", "short", "reconcile"]);
});

test("fixItems lists a budget over or near its limit, a late goal, automatic movements and a repeated charge, and skips what is fine", () => {
  const budget = (id: string, spentCents: number, over = false, near = false) => ({
    id, name: id, categoryId: id, currency: "COP", limitCents: 100_000, spentCents, overThreshold: near, overspent: over,
  });
  const goal = (id: string, over: Partial<{ reachedTarget: boolean; behindPace: boolean; targetDate: string | null }>) => ({
    id, name: id, currency: "COP", reachedTarget: false, behindPace: false, targetDate: null, remainingCents: 500, requiredMonthlyCents: null, ...over,
  });
  const items = fixItems({
    accounts: [],
    inboxCount: 0,
    shortLoans: [],
    staleCount: 0,
    today: "2026-12-09",
    budgets: [budget("fine", 10_000), budget("near", 90_000, false, true), budget("over", 130_000, true, true)],
    goals: [goal("ok", {}), goal("slow", { behindPace: true }), goal("old", { targetDate: "2026-10-09" }), goal("done", { reachedTarget: true, behindPace: true })],
    autoCount: 3,
    autoRange: { start: "2026-12-01", endExclusive: "2027-01-01" },
    repeated: [{ categoryId: "c1", categoryName: "Arriendo", count: 2, amountCents: 135_000_000, currency: "COP", month: "2026-12" }],
    latePayments: [{ id: "p1", name: "Predial", amountCents: 42_000_000, dueOn: "2026-12-03", currency: "COP" }],
  });

  assert.deepEqual(
    items.map((item) => (item.kind === "budget" ? `budget:${item.id}:${item.over}` : item.kind === "goal" ? `goal:${item.id}:${item.pastDue}` : item.kind)),
    ["late", "budget:over:true", "budget:near:false", "repeat", "auto", "goal:slow:false", "goal:old:true"],
  );
  const auto = items.find((item) => item.kind === "auto");
  assert.deepEqual(auto && auto.kind === "auto" ? [auto.from, auto.to] : null, ["2026-12-01", "2026-12-31"]);
  const repeat = items.find((item) => item.kind === "repeat");
  assert.deepEqual(repeat && repeat.kind === "repeat" ? [repeat.from, repeat.to] : null, ["2026-12-01", "2026-12-31"]);
});
