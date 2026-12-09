import "server-only";

import { nextDebtPayment } from "@/lib/fund/glance";

import { getAccountBalances } from "@/db/queries/account-balances";
import { listAccounts } from "@/db/queries/accounts";
import {
  getDebtOverviewWithPockets,
  sumDebtCreditTotals,
  toBillKey,
} from "@/db/queries/debt-overview";
import type { DebtOverviewRow, DebtPocket } from "@/db/queries/debt-overview";
import { BASE_CURRENCY, type CurrencyCode } from "@/lib/currency";
import type { PayFromAccount } from "@/lib/pocket-cover";

// One consolidated set, in one currency. Every figure in it is denominated in
// `currency` and none of them counts a movement, a limit or a rate booked in
// another one (RF-124).
export type DebtCurrencyTotals = {
  currency: CurrencyCode;
  // The debts owing in this currency, which is not the fund's debt count: a card
  // that bills in pesos and buys in dollars is one of each.
  debtCount: number;
  owedCents: number;
  monthlyInterestCents: number;
  // The share of the owed magnitude the summed interest is charged at, the one
  // definition of the consolidated rate: no screen divides the two totals.
  monthlyRatePct: number;
  // Null when no debt billing in this currency carries a limit, which is not the
  // same as a cupo spent down to zero (RF-117).
  availableCreditCents: number | null;
  creditLimitCents: number | null;
};

export type DebtSubtype = "card" | "loan";

export type DebtsScreenData = {
  totals: DebtCurrencyTotals & {
    // One set per currency the fund's debts hold, the base currency first and
    // always present, then the rest in currency order. The flat figures above
    // ARE that first set — the base currency's, never a sum across the vector.
    byCurrency: DebtCurrencyTotals[];
    nextPayment: {
      accountId: string;
      // Null while no minimum is known (RF-254): the date stands, the figure is never a zero.
      amountCents: number | null;
      // What the paying debt bills in, so the figure is drawn in it.
      currency: CurrencyCode;
      date: string;
      // A loan's cuota number when the payment is one.
      instalmentNumber?: number;
      name: string;
    } | null;
  };
  withTerms: (DebtOverviewRow & {
    name: string;
    // A debt of the caller's own, not the fund's: its row wears the personal mark.
    personal: boolean;
    // Another member's personal debt (RF-58): read-only, named by its owner.
    foreignOwner: boolean;
    ownerName: string | null;
    canWrite: boolean;
    // Who pays this credit when somebody else does (RF-211); null for any other debt.
    paidBy: string | null;
    // A card or a loan: which form edits it (RF-286) and what «Pagar» asks of it (RF-281).
    subtype: DebtSubtype;
  })[];
  withoutTerms: {
    accountId: string;
    name: string;
    personal: boolean;
    foreignOwner: boolean;
    ownerName: string | null;
    // The same pair the overview carries: the pocket the debt settles in, and
    // the ones it does not (RF-121).
    currency: CurrencyCode;
    owedCents: number;
    creditCents: number;
    otherOwed: DebtPocket[];
    canWrite: boolean;
    paidBy: string | null;
    subtype: DebtSubtype;
  }[];
  payFrom: PayFromAccount[];
};

// The set a currency starts at, so a currency the fund holds nothing in still
// reads as a zero rather than as nothing.
function emptyTotals(currency: CurrencyCode): DebtCurrencyTotals {
  return {
    currency,
    debtCount: 0,
    owedCents: 0,
    monthlyInterestCents: 0,
    monthlyRatePct: 0,
    availableCreditCents: null,
    creditLimitCents: null,
  };
}

// Adds one debt's pocket onto the running sets, one currency at a time. The
// settlement pocket carries the interest it is charged; a pocket in another
// currency carries a magnitude and nothing else, since a rate is written into
// the terms of the currency the card bills in (RF-79, RF-124).
// A liability's balance is negative while it owes (RNF-05); a pocket in credit
// is positive and owes nothing, so it never lowers or lifts a total.
function owedOf(balanceCents: number): number {
  return Math.max(0, -balanceCents);
}

function creditOf(balanceCents: number): number {
  return Math.max(0, balanceCents);
}

function addOwed(
  sets: Map<CurrencyCode, DebtCurrencyTotals>,
  currency: CurrencyCode,
  owedCents: number,
  monthlyInterestCents: number,
): void {
  const totals = sets.get(currency) ?? emptyTotals(currency);

  sets.set(currency, {
    ...totals,
    debtCount: totals.debtCount + 1,
    owedCents: totals.owedCents + owedCents,
    monthlyInterestCents: totals.monthlyInterestCents + monthlyInterestCents,
  });
}

/**
 * Everything the debts screen renders, in ONE fan-out of three existing reads
 * (RF-83, RF-117, RNF-09): the terms-carrying overview, the account roster for
 * names, the kind partition and what the caller may write, the derived balances
 * for the no-terms owed magnitudes. The
 * awaits never chain — three round trips, no more. Every figure arrives already
 * derived from the backend and stays integer cents.
 *
 * The totals come out one set per currency (RF-124): a card that bills in pesos
 * and buys in dollars owes in both, and there is no single number for what it
 * owes. Every set is labelled by the screen and no figure crosses two of them.
 */
export async function getDebtsScreenData(
  options: { withoutForeign?: boolean } = {},
): Promise<DebtsScreenData> {
  const [{ rows: overview, toBillByPocket }, accounts, balances] = await Promise.all([
    getDebtOverviewWithPockets(),
    listAccounts({ archived: false }),
    getAccountBalances(),
  ]);

  // Another member's personal debts are theirs to plan: Inicio and the Planeación hub
  // ask for the rest, the Deudas screen for all of them, each named by its owner (RF-58).
  if (options.withoutForeign) {
    for (let at = accounts.length - 1; at >= 0; at--) {
      if (accounts[at].foreignOwner) accounts.splice(at, 1);
    }
  }

  const nameById = new Map(accounts.map((account) => [account.id, account.name]));
  // The roster's own projection carries the write privilege, so no debt costs a
  // second statement to learn what its caller may do to it.
  const writableById = new Map(
    accounts.map((account) => [account.id, account.canWrite]),
  );
  const ownerById = new Map(
    accounts.map((account) => [
      account.id,
      { foreignOwner: account.foreignOwner, ownerName: account.ownerName },
    ]),
  );
  const subtypeById = new Map(accounts.map((account) => [account.id, account.subtype === "loan" ? "loan" : "card"] as const));
  const paidByById = new Map(accounts.map((account) => [account.id, account.thirdParty?.personName ?? null]));
  const personalById = new Map(
    accounts.map((account) => [account.id, account.ownerUserId !== null]),
  );
  // The view answers one row per account AND currency, so the key is the pair:
  // keyed by the account alone, the last currency read would win and a card's
  // peso balance would report whatever its dollar pocket happened to hold.
  const balanceByPocket = new Map(
    balances.map((balance) => [
      `${balance.accountId}:${balance.currency}`,
      balance.balanceCents,
    ]),
  );

  // The overview holds the liabilities that carry terms (RF-78), archived ones
  // included — its join filters only by kind. An archived account is off the
  // active roster, so it drops here and stays out of the totals below.
  const withTerms = overview.flatMap((row) => {
    const name = nameById.get(row.accountId);
    if (name === undefined) return [];

    return [
      {
        ...row,
        name,
        personal: personalById.get(row.accountId) ?? false,
        foreignOwner: ownerById.get(row.accountId)?.foreignOwner ?? false,
        ownerName: ownerById.get(row.accountId)?.ownerName ?? null,
        // Absent from the roster is a debt the caller may not write.
        canWrite: writableById.get(row.accountId) ?? false,
        paidBy: paidByById.get(row.accountId) ?? null,
        subtype: subtypeById.get(row.accountId) ?? "card",
      },
    ];
  });

  // A liability absent from the overview owes without a rate (RF-78, RF-79); its
  // owed and its credit are the two sides of the derived balance, never a stored
  // figure, read in the pocket it settles in and with its other pockets beside
  // it.
  const withTermsIds = new Set(withTerms.map((row) => row.accountId));
  const withoutTerms = accounts
    .filter((account) => account.kind === "liability" && !withTermsIds.has(account.id))
    .map((account) => {
      const settlementCents =
        balanceByPocket.get(`${account.id}:${account.settlementCurrency}`) ?? 0;

      return {
        accountId: account.id,
        name: account.name,
        personal: account.ownerUserId !== null,
        foreignOwner: account.foreignOwner,
        ownerName: account.ownerName,
        currency: account.settlementCurrency,
        owedCents: owedOf(settlementCents),
        creditCents: creditOf(settlementCents),
        otherOwed: account.balances
          .filter((balance) => balance.currency !== account.settlementCurrency)
          .map((balance) => ({
            currency: balance.currency,
            owedCents: owedOf(balance.balanceCents),
            creditCents: creditOf(balance.balanceCents),
            // Read off the overview's statement; only shown, never summed (RF-124).
            toBillCents: toBillByPocket.get(toBillKey(account.id, balance.currency)) ?? null,
          })),
        canWrite: account.canWrite,
        paidBy: account.thirdParty?.personName ?? null,
        subtype: (account.subtype === "loan" ? "loan" : "card") as DebtSubtype,
      };
    });

  // Every pocket of every debt, folded into the set of the currency it is
  // denominated in. A no-terms debt has no rate, so only the overview rows
  // contribute interest (RF-79), and only their settlement pocket does: the
  // terms are written against the currency the card bills in.
  const sets = new Map<CurrencyCode, DebtCurrencyTotals>();
  // Only the owed side is summed: a pocket in credit adds 0, and the overview
  // already strikes no interest on it.
  for (const row of withTerms) {
    addOwed(sets, row.currency, row.owedCents, row.monthlyInterestCents);
    for (const pocket of row.otherOwed) {
      addOwed(sets, pocket.currency, pocket.owedCents, 0);
    }
  }
  for (const debt of withoutTerms) {
    addOwed(sets, debt.currency, debt.owedCents, 0);
    for (const pocket of debt.otherOwed) {
      addOwed(sets, pocket.currency, pocket.owedCents, 0);
    }
  }

  // Exactly the debts that carry a limit (RF-117), one set per currency: one
  // without a limit is skipped rather than counted as a zero, so it neither
  // lifts a summed limit nor drags a summed available down.
  for (const credit of sumDebtCreditTotals(withTerms)) {
    const totals = sets.get(credit.currency) ?? emptyTotals(credit.currency);
    sets.set(credit.currency, {
      ...totals,
      availableCreditCents: credit.availableCreditCents,
      creditLimitCents: credit.creditLimitCents,
    });
  }

  // The base currency always answers, whether or not a debt settles in it: the
  // fund is kept in it, so its set is the one the flat figures below read and a
  // fund with no debt at all still states a zero rather than nothing.
  if (!sets.has(BASE_CURRENCY)) sets.set(BASE_CURRENCY, emptyTotals(BASE_CURRENCY));

  // The base currency first, the rest in currency order: the head of the vector
  // is what the flat figures read, so it has to be the same set every time.
  const byCurrency = [...sets.values()]
    .sort((left, right) => {
      if (left.currency === BASE_CURRENCY) return -1;
      if (right.currency === BASE_CURRENCY) return 1;
      return left.currency.localeCompare(right.currency);
    })
    .map((totals) => ({
      ...totals,
      // The share of the owed magnitude the interest above is charged at, struck
      // over the whole debt in this currency — the no-terms debts included, since
      // they are in the total the tile sits under. Derived once here so no screen
      // divides two totals of its own.
      monthlyRatePct:
        totals.owedCents > 0 ? totals.monthlyInterestCents / totals.owedCents : 0,
    }));

  // The earliest named due date carries the consolidated next payment (RF-83):
  // that row's minimum alone, its instalments already inside it (RF-136), the currency it
  // bills in, and the debt it belongs to — its id as well as its name, so the row
  // that carries the badge is named rather than matched back by hand. Only a debt
  // that owes in the pocket it bills in competes: one at zero or in credit has
  // nothing to pay, whatever date its terms name.
  const next = nextDebtPayment(withTerms, { countMinimumPaid: true });
  const nextPayment: DebtsScreenData["totals"]["nextPayment"] =
    next === null
      ? null
      : {
          accountId: next.accountId,
          amountCents: next.amountCents,
          currency: next.row.currency,
          date: next.date,
          instalmentNumber: next.instalmentNumber,
          name: next.row.name,
        };

  // A debt is paid from an asset (RF-16), so the source picker is filtered out of
  // the roster already read — never a fifth round trip, and never a liability.
  // Only an asset the caller may write: a payment out of another member's is refused.
  const payFrom = accounts
    .filter((account) => account.kind === "asset" && account.canWrite)
    .map((account) => ({
      id: account.id,
      name: account.name,
      currency: account.settlementCurrency,
      // What the source settles in, never a sum across the currencies it holds
      // (RF-124). The roster orders the settlement pocket first.
      balanceCents: account.balances[0]?.balanceCents ?? 0,
      pockets: accounts
        .filter((pocket) => pocket.parentAccountId === account.id && pocket.archivedAt === null)
        .map((pocket) => ({
          id: pocket.id,
          name: pocket.name,
          balanceCents:
            pocket.balances.find((balance) => balance.currency === pocket.settlementCurrency)?.balanceCents ?? 0,
          openedOn: pocket.initialBalanceOn,
        })),
    }));

  return {
    totals: { ...byCurrency[0], byCurrency, nextPayment },
    withTerms,
    withoutTerms,
    payFrom,
  };
}
