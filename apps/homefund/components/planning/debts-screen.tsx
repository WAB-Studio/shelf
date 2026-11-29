"use client";

import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, CircleAlert, CreditCard, Plus } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";

import { OwnerMark } from "@/components/fund/owner-mark";
import { CardLimitDialog } from "@/components/planning/card-limit-dialog";
import { DebtFormDialog } from "@/components/planning/debt-form-dialog";
import type { DebtTermsTarget } from "@/components/planning/debt-form-dialog";
import { DebtPaymentDialog, paymentDebtOf, type PaymentDebt } from "@/components/planning/debt-payment-dialog";
import { DebtsTable } from "@/components/planning/debts-table";
import {
  CreditAndOwedLine,
  owesBesideCredit,
  PocketFigure,
} from "@/components/planning/debts-table";
import type { DebtTableRow } from "@/components/planning/debts-table";
import {
  Box,
  Button,
  Card,
  Disc,
  EmptyState,
  Figure,
  FigureRow,
  Flex,
  Heading,
  Money,
  ScreenHeader,
  Separator,
  StatTiles,
  Text,
} from "@/components/ui";
import type { DebtCurrencyTotals, DebtSubtype, DebtsScreenData } from "@/db/queries/debts-screen";
import type { DebtOverviewRow, DebtPocket } from "@/db/queries/debt-overview";
import { Link as LocaleLink, useRouter } from "@/i18n/navigation";
import {
  BASE_CURRENCY,
  isOfferedCurrency,
  type CurrencyCode,
  type OfferedCurrency,
} from "@/lib/currency";
import { civilDateToDate, todayInBogota } from "@/lib/dates";
import { formatRatePercent } from "@/lib/validation/debt-terms";
import { useMoneyText } from "@/lib/use-privacy";
import type { Locale } from "@/lib/locales";

const PAGE_SIZE = 10;

// The em dash a tile with nothing to name reads as in the desktop design, not a word a
// translator would ever change.
const NO_VALUE = "—";

// Paging is the only client model the table needs: the rows are ordered here and
// scoped by Postgres, so no sorting or filtering feature is registered.
const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});
const columnHelper = createColumnHelper<typeof features, DebtTableRow>();
const columns = columnHelper.columns([columnHelper.accessor("accountId", {})]);

// The dialog is one instance driven by this: which mode it opens in, for
// everything but "create" which liability it acts on, and what that liability
// bills in — every amount the dialog reads and writes is in that currency.
type DialogTarget =
  | { mode: "create"; subtype: DebtSubtype }
  | { mode: "complete"; account: DebtTermsTarget; currency: CurrencyCode }
  | {
      mode: "pay";
      account: PaymentDebt;
      currency: CurrencyCode;
    };

type LimitCard = {
  accountId: string;
  name: string;
  currency: OfferedCurrency;
  creditLimitCents: number | null;
};

// A row with its name and owner, which is what the phone's cards read.
type OverviewCard = DebtOverviewRow & {
  name: string;
  subtype: string;
  personal: boolean;
  foreignOwner: boolean;
  ownerName: string | null;
  paidBy: string | null;
};

// What the currency picker offers and what the terms schema takes. A row may
// settle in a code that reached the ledger before the list did; its terms are
// then typed in the base currency's scale, which is the one the column keeps.
function offeredCurrency(currency: CurrencyCode): OfferedCurrency {
  return isOfferedCurrency(currency) ? currency : BASE_CURRENCY;
}

// The pockets a debt holds beside the one it bills in, each drawn in its own
// currency and never added to the figure above it (RF-124).
function OtherOwed({ pockets }: { pockets: DebtPocket[] }) {
  return pockets.map((pocket) => (
    <PocketFigure
      key={pocket.currency}
      owedCents={pocket.owedCents}
      creditCents={pocket.creditCents}
      currency={pocket.currency}
    />
  ));
}

/**
 * The consolidated debts area (RF-83, RF-117): the fund's four figures over the
 * dense table of the desktop design on a laptop, and the same liabilities as cards read by
 * their `debtKind` on a phone. Every figure arrives already derived from the
 * backend and stays integer cents; the peso and percent readings are display
 * only. One `DebtFormDialog` serves the header's «Nueva tarjeta» and «Nuevo préstamo»
 * and each liability's terms, and the same target state opens the payment
 * (RF-16).
 */
export function DebtsScreen({
  data,
  hasGroup,
  newSubtype,
  children,
}: {
  data: DebtsScreenData;
  hasGroup: boolean;
  // The class a link asked to open the form on (RF-286).
  newSubtype?: DebtSubtype | null;
  // What the fund's members owe each other (RF-183), under the debts at every width.
  children?: ReactNode;
}) {
  const moneyText = useMoneyText();
  const t = useTranslations("debts");
  const tKey = useTranslations();
  const format = useFormatter();
  const locale = useLocale() as Locale;
  const router = useRouter();

  const [target, setTarget] = useState<DialogTarget | null>(
    newSubtype ? { mode: "create", subtype: newSubtype } : null,
  );
  // «Cambiar cupo» keeps its own state beside the form's: it opens on the cupo the card read when pressed.
  const [limitCard, setLimitCard] = useState<LimitCard | null>(null);

  function limitTarget(card: {
    accountId: string;
    name: string;
    currency: CurrencyCode;
    creditLimitCents: number | null;
  }) {
    setLimitCard({ ...card, currency: offeredCurrency(card.currency) });
  }

  const { totals, withTerms, withoutTerms, payFrom } = data;
  const isEmpty = withTerms.length === 0 && withoutTerms.length === 0;
  const debtCount = withTerms.length + withoutTerms.length;

  function shortDate(date: string): string {
    return format.dateTime(civilDateToDate(date), {
      day: "numeric",
      month: "short",
    });
  }

  function payTarget(
    account: PaymentDebt,
    currency: CurrencyCode,
  ) {
    setTarget({ mode: "pay", account, currency });
  }

  // The table sorts nothing: the rows arrive here in the order its due-date
  // column inks as sorted, the debts with no date last, then by name.
  const rows = useMemo<DebtTableRow[]>(() => {
    const all: DebtTableRow[] = [
      ...withTerms.map((row) => ({
        accountId: row.accountId,
        name: row.name,
        personal: row.personal,
        foreignOwner: row.foreignOwner,
        ownerName: row.ownerName,
        currency: row.currency,
        owedCents: row.owedCents,
        creditCents: row.creditCents,
        otherOwed: row.otherOwed,
        subtype: row.subtype,
        terms: row,
        canWrite: row.canWrite,
        paidBy: row.paidBy,
      })),
      ...withoutTerms.map((debt) => ({ ...debt, terms: null })),
    ];

    return all.sort((a, b) => {
      const left = a.terms?.nextDueDate ?? null;
      const right = b.terms?.nextDueDate ?? null;
      if (left !== right) {
        if (left === null) return 1;
        if (right === null) return -1;
        return left < right ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [withTerms, withoutTerms]);

  const table = useTable(
    {
      features,
      data: rows,
      columns,
      initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
    },
    (state) => ({ pagination: state.pagination }),
  );

  const pageRows = table.getPaginatedRowModel().rows.map((row) => row.original);

  // One door per class of debt: each opens its own form (RF-286).
  const addButtons = (
    <Flex gap="2" wrap="wrap">
      <Button type="button" onClick={() => setTarget({ mode: "create", subtype: "card" })}>
        <Plus size={16} />
        {t("addCard")}
      </Button>
      <Button type="button" variant="surface" color="gray" onClick={() => setTarget({ mode: "create", subtype: "loan" })}>
        <Plus size={16} />
        {t("addLoan")}
      </Button>
    </Flex>
  );

  // The table's own slot: inside its frame the stack keeps its own height, so
  // the column headers stay on screen.
  const tableEmpty = (
    <EmptyState
      title={t("emptyTitle")}
      description={t("emptyDescription")}
      action={addButtons}
    />
  );

  // Every set the fund's debts add up to, one currency each, and the label each
  // one is read under. A single-currency fund is its own label, so it keeps the
  // bare band it has always had.
  const currencySets = totals.byCurrency;
  const manyCurrencies = currencySets.length > 1;

  function currencyLabel(currency: CurrencyCode): string {
    return tKey("planning.inCurrency", { currency });
  }

  // The four figures of the artboard, struck IN ONE CURRENCY: every one of them
  // arrives derived — the rate is the backend's own share of that currency's
  // balance and the cupo its own sum over the debts that carry a limit and bill
  // in it — so no tile can disagree with the column it sits over, and none of
  // them counts a figure booked in another currency (RF-124).
  //
  // The next payment falls in the currency the paying debt bills in, so it sits
  // in that set alone rather than under every one of them.
  function tilesFor(set: DebtCurrencyTotals) {
    const nextPayment =
      totals.nextPayment !== null && totals.nextPayment.currency === set.currency
        ? totals.nextPayment
        : null;

    return [
      {
        key: "total",
        label: t("tileTotal"),
        value: (
          <Money
            minor={set.owedCents}
            currency={set.currency}
            signed={false}
            size="inherit"
          />
        ),
        note: t("tileTotalNote", { count: set.debtCount }),
      },
      {
        key: "interest",
        label: t("tileMonthlyInterest"),
        // A zero is said, not drawn: no rate on any of these debts.
        value:
          set.monthlyInterestCents === 0 ? (
            t("tileNoInterest")
          ) : (
            <Money
              minor={set.monthlyInterestCents}
              currency={set.currency}
              signed={false}
              size="inherit"
            />
          ),
        note:
          set.monthlyInterestCents === 0
            ? undefined
            : t("tileMonthlyInterestNote", {
                pct: format.number(set.monthlyRatePct, {
                  style: "percent",
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }),
              }),
      },
      {
        key: "nextPayment",
        label: t("tileNextPayment"),
        value:
          nextPayment === null || nextPayment.amountCents === null ? (
            NO_VALUE
          ) : (
            <Money
              minor={nextPayment.amountCents}
              currency={nextPayment.currency}
              signed={false}
              size="inherit"
            />
          ),
        note:
          nextPayment === null
            ? t("tileNoNextPayment")
            : nextPayment.instalmentNumber !== undefined
              ? t(nextPayment.date < todayInBogota() ? "tileNextPaymentOverdueInstalment" : "tileNextPaymentInstalment", {
                  number: nextPayment.instalmentNumber,
                  date: shortDate(nextPayment.date),
                  name: nextPayment.name,
                })
            : t(nextPayment.amountCents === null ? "tileNextPaymentNoMinimum" : "tileNextPaymentNote", {
                date: shortDate(nextPayment.date),
                name: nextPayment.name,
              }),
      },
      {
        key: "availableCredit",
        label: t("tileAvailableCredit"),
        // Absent, not a zero, when no debt billing in this currency carries a
        // limit: a cupo nobody granted is not a cupo spent (RF-117).
        value:
          set.availableCreditCents === null ? (
            NO_VALUE
          ) : (
            <Money
              minor={Math.min(set.availableCreditCents, set.creditLimitCents ?? set.availableCreditCents)}
              currency={set.currency}
              signed={false}
              size="inherit"
            />
          ),
        note:
          set.creditLimitCents === null
            ? undefined
            : t("tileAvailableCreditNote", {
                amount: moneyText(set.creditLimitCents, set.currency, locale),
              }),
      },
    ];
  }

  return (
    <Flex direction="column" gap="4">
      {/* The laptop's band and table, and the phone's header and cards: exactly
          one set is displayed at any width. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <ScreenHeader
          title={t("title")}
          meta={
            totals.nextPayment === null
              ? t("listMetaNoPayment", { count: debtCount })
              : t("listMeta", {
                  count: debtCount,
                  date: shortDate(totals.nextPayment.date),
                })
          }
          actions={addButtons}
        />
        {/* One labelled set per currency, none of them summing another: a card
            that bills in pesos and buys in dollars owes in both (RF-124). */}
        <Flex direction="column" gap="3">
          {manyCurrencies && (
            <Heading as="h2" size="3">
              {tKey("common.currencyTotals")}
            </Heading>
          )}
          {currencySets.map((set) => (
            <Flex key={set.currency} direction="column" gap="2">
              {manyCurrencies && (
                <Text size="2" color="gray">
                  {currencyLabel(set.currency)}
                </Text>
              )}
              <StatTiles tiles={tilesFor(set)} />
            </Flex>
          ))}
        </Flex>
        <DebtsTable
          rows={pageRows}
          // The fund's next payment, so the badge names the same debt on every
          // page rather than each page's own earliest.
          nextPaymentAccountId={totals.nextPayment?.accountId ?? null}
          page={table.state.pagination.pageIndex + 1}
          pageSize={PAGE_SIZE}
          total={rows.length}
          empty={tableEmpty}
          onPrev={() => table.previousPage()}
          onNext={() => table.nextPage()}
          onPay={(row) => payTarget(paymentDebtOf(row), row.currency)}
          onDetail={(row) => router.push(`/planning/debts/${row.accountId}`)}
          onChangeLimit={(row) =>
            limitTarget({
              accountId: row.accountId,
              name: row.name,
              currency: row.currency,
              creditLimitCents: row.terms?.creditLimitCents ?? null,
            })
          }
          onEditTerms={(row) =>
            setTarget({
              mode: "complete",
              account: {
                accountId: row.accountId,
                name: row.name,
                owedCents: row.owedCents,
                subtype: row.subtype,
                stored: row.terms?.stored,
              },
              currency: row.currency,
            })
          }
        />
      </Box>

      <Box display={{ initial: "block", lg: "none" }}>
        <Flex direction="column" gap="4">
          <ScreenHeader
            title={t("title")}
            actions={addButtons}
          />


          {/* The same labelled sets the laptop's band draws, stacked (RF-124). */}
          <Flex direction="column" gap="4">
            {manyCurrencies && (
              <Text size="2" weight="medium">
                {tKey("common.currencyTotals")}
              </Text>
            )}
            {currencySets.map((set) => (
              <Flex key={set.currency} direction="column" gap="1">
                <Text size="2" color="gray">
                  {manyCurrencies
                    ? `${t("total")} · ${currencyLabel(set.currency)}`
                    : t("total")}
                </Text>
                <Figure as="h2" size="8">
                  {moneyText(set.owedCents, set.currency, locale)}
                </Figure>
                {totals.nextPayment === null && set === currencySets[0] && (
                  <Flex gap="2" align="baseline">
                    <Text size="2" color="gray">
                      {t("tileNextPayment")}
                    </Text>
                    <Text size="2" color="gray">
                      {NO_VALUE}
                    </Text>
                    <Text size="2" color="gray">
                      {t("tileNoNextPayment")}
                    </Text>
                  </Flex>
                )}
                {totals.nextPayment !== null &&
                  totals.nextPayment.currency === set.currency && (
                    <Text size="2" color="gray">
                      {t(totals.nextPayment.amountCents === null ? "nextPaymentNoMinimum" : "nextPayment", {
                        amount:
                          totals.nextPayment.amountCents === null
                            ? ""
                            : moneyText(
                                totals.nextPayment.amountCents,
                                totals.nextPayment.currency,
                                locale,
                              ),
                        date: format.dateTime(
                          civilDateToDate(totals.nextPayment.date),
                          { day: "numeric", month: "short" },
                        ),
                      })}
                    </Text>
                  )}
                <Text size="2" color="gray">
                  {set.monthlyInterestCents === 0
                    ? t("tileNoInterest")
                    : t("monthlyInterest", {
                        amount: moneyText(
                          set.monthlyInterestCents,
                          set.currency,
                          locale,
                        ),
                      })}
                </Text>
              </Flex>
            ))}
          </Flex>

          {isEmpty ? (
            <EmptyState
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              action={addButtons}
            />
          ) : (
            <Flex direction="column" gap="3">
              {withTerms.map((row) => {
                const onPay = row.canWrite
                  ? () =>
                      payTarget(paymentDebtOf({ ...row, terms: row }), row.currency)
                  : undefined;

                return row.debtKind === "revolving" ? (
                  <RevolvingCard
                    key={row.accountId}
                    row={row}
                    onPay={onPay}
                    onChangeLimit={
                      row.canWrite && row.subtype === "card"
                        ? () =>
                            limitTarget({
                              accountId: row.accountId,
                              name: row.name,
                              currency: row.currency,
                              creditLimitCents: row.creditLimitCents,
                            })
                        : undefined
                    }
                  />
                ) : (
                  <InstallmentCard key={row.accountId} row={row} onPay={onPay} />
                );
              })}
              {withoutTerms.map((debt) => (
                <NoTermsCard
                  key={debt.accountId}
                  debt={debt}
                  onChangeLimit={
                    debt.canWrite && debt.subtype === "card"
                      ? () =>
                          limitTarget({
                            accountId: debt.accountId,
                            name: debt.name,
                            currency: debt.currency,
                            creditLimitCents: null,
                          })
                      : undefined
                  }
                  onComplete={
                    debt.canWrite
                      ? () =>
                          setTarget({
                            mode: "complete",
                            account: {
                              accountId: debt.accountId,
                              name: debt.name,
                              owedCents: debt.owedCents,
                              subtype: debt.subtype,
                            },
                            currency: debt.currency,
                          })
                      : undefined
                  }
                  onPay={
                    debt.canWrite
                      ? () =>
                          payTarget(paymentDebtOf({ ...debt, terms: null }), debt.currency)
                      : undefined
                  }
                />
              ))}
            </Flex>
          )}
        </Flex>
      </Box>

      {children}

      <DebtFormDialog
        open={target?.mode === "create" || target?.mode === "complete"}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        mode={target?.mode === "complete" ? "complete" : "create"}
        subtype={
          target?.mode === "complete" ? target.account.subtype : target?.mode === "create" ? target.subtype : "card"
        }
        hasGroup={hasGroup}
        account={target?.mode === "complete" ? target.account : undefined}
        // The terms are typed in the minor unit of what the debt bills in
        // (RF-121). A new debt picks its own currency in the form, so the create mode falls
        // back to the base one.
        currency={
          target?.mode === "complete"
            ? offeredCurrency(target.currency)
            : BASE_CURRENCY
        }
      />

      {limitCard !== null && (
        <CardLimitDialog
          open
          onOpenChange={(open) => {
            if (!open) setLimitCard(null);
          }}
          card={limitCard}
        />
      )}

      {target?.mode === "pay" && (
        <DebtPaymentDialog
          open
          onOpenChange={(open) => {
            if (!open) setTarget(null);
          }}
          debt={target.account}
          currency={target.currency}
          payFrom={payFrom}
        />
      )}
    </Flex>
  );
}

// The head row every card shares: disc, name over a meta line, owed on the
// right — the pocket the debt bills in, and under it what it owes in a currency
// it does not, each drawn in its own and never added to the other (RF-124).
function CardHead({
  icon: Icon,
  tint,
  name,
  personal,
  foreignOwner,
  ownerName,
  meta,
  paidBy,
  currency,
  owedCents,
  creditCents,
  otherOwed,
}: {
  icon: LucideIcon;
  tint: string;
  name: string;
  personal: boolean;
  foreignOwner: boolean;
  ownerName: string | null;
  meta: string;
  // Who pays the credit when somebody else does.
  paidBy: string | null;
  currency: CurrencyCode;
  owedCents: number;
  creditCents: number;
  otherOwed: DebtPocket[];
}) {
  const t = useTranslations("debts");
  const beside = owesBesideCredit(creditCents, otherOwed);

  return (
    <Flex direction="column" gap="2">
      <FigureRow
        lead={
          <Disc
            size={42}
            radius={5}
            surface={`var(--${tint}-a3)`}
            ink={`var(--${tint}-11)`}
          >
            <Icon size={20} />
          </Disc>
        }
        figure={
          beside ? undefined : (
            <Flex direction="column" align="end">
              <PocketFigure
                owedCents={owedCents}
                creditCents={creditCents}
                currency={currency}
                bold
              />
              <OtherOwed pockets={otherOwed} />
            </Flex>
          )
        }
      >
        <Flex align="center" gap="2" wrap="wrap" minWidth="0">
          <Text weight="bold">{name}</Text>
          <OwnerMark personal={personal} foreignOwner={foreignOwner} ownerName={ownerName} />
        </Flex>
        <Text size="1" color="gray">
          {meta}
        </Text>
        {paidBy !== null && (
          <Text size="1" color="gray">
            {t("paidBy", { person: paidBy })}
          </Text>
        )}
      </FigureRow>
      {beside && (
        // The credit with a pocket owed is a line too long to sit beside the
        // name: it takes the card's whole width under the head, wrapping at its
        // dots, so the name keeps the row.
        <Flex direction="column">
          <CreditAndOwedLine
            creditCents={creditCents}
            currency={currency}
            otherOwed={otherOwed}
            align="left"
          />
          <OtherOwed pockets={otherOwed.filter((p) => p.owedCents === 0)} />
        </Flex>
      )}
    </Flex>
  );
}

// A footer label over its value; the value already reads as a formatted string.
function Stat({
  label,
  value,
  align,
}: {
  label: string;
  value: string;
  align?: "right";
}) {
  return (
    <Flex direction="column" gap="1">
      <Text size="1" color="gray" align={align}>
        {label}
      </Text>
      <Figure size="2" weight="medium" align={align}>
        {value}
      </Figure>
    </Flex>
  );
}

/**
 * The card's footer. Reading a debt is offered to everyone it is shown to, so
 * the door onto its cuotas and its extractos is never gated — the phone has no
 * other way in (RF-58, RF-81). The abono is the caller's own privilege
 * and arrives absent when the policies would refuse it (RF-16).
 */
function CardActions({
  accountId,
  loan,
  onPay,
}: {
  accountId: string;
  loan: boolean;
  onPay?: () => void;
}) {
  const t = useTranslations("debts");

  return (
    <Flex justify="end" align="center" gap="2">
      <Button asChild tap variant="ghost" size="2" color="gray">
        <LocaleLink href={`/planning/debts/${accountId}`}>
          {t("rowDetail")}
        </LocaleLink>
      </Button>
      {onPay && (
        <Button type="button" tap variant="ghost" size="2" onClick={onPay}>
          {t(loan ? "rowPayLoan" : "rowPayCard")}
        </Button>
      )}
    </Flex>
  );
}

function RevolvingCard({
  row,
  onPay,
  onChangeLimit,
}: {
  row: OverviewCard;
  onPay?: () => void;
  // Absent for a caller who cannot write the card: «Falta el cupo» is then text.
  onChangeLimit?: () => void;
}) {
  const moneyText = useMoneyText();
  const t = useTranslations("debts");
  const format = useFormatter();
  const locale = useLocale() as Locale;

  const cupoMissing = row.subtype === "card" && row.creditLimitCents === null;
  // A card in credit or at zero owes no minimum (RF-80).
  const showMinimum = row.minimumPaymentCents !== null && row.owedCents > 0 && !row.minimumPaid;
  const hasFooter =
    showMinimum ||
    row.minimumPaid ||
    row.nextCutOffDate !== null ||
    row.availableCreditCents !== null ||
    cupoMissing;

  return (
    <Card>
      <Flex direction="column" gap="3">
        <CardHead
          icon={CreditCard}
          tint="indigo"
          name={row.name}
          personal={row.personal}
          foreignOwner={row.foreignOwner}
          ownerName={row.ownerName}
          paidBy={row.paidBy}
          meta={
            row.stored.rateMissing
              ? t("revolvingMetaNoRate")
              : t("revolvingMeta", {
                  // The rate as the person typed it: the stored annual fraction shifted as text, never a monthly step.
                  rate: formatRatePercent(row.annualRate, locale === "es" ? "," : "."),
                })
          }
          currency={row.currency}
          owedCents={row.owedCents}
          creditCents={row.creditCents}
          otherOwed={row.otherOwed}
        />

        {hasFooter && (
          <>
            <Separator size="4" />
            {row.minimumPaid && (
              <Text size="2" color="gray">
                {t("minimumPaidMonth", {
                  month: format.dateTime(civilDateToDate(row.nextDueDate ?? row.nextCutOffDate ?? todayInBogota()), {
                    month: "long",
                  }),
                })}
              </Text>
            )}
            {(showMinimum || row.nextCutOffDate !== null) && (
              <Flex justify="between" gap="3">
                {showMinimum && (
                  <Stat
                    label={t("minimumPayment")}
                    value={moneyText(
                      row.minimumPaymentCents!,
                      row.currency,
                      locale,
                    )}
                  />
                )}
                {row.nextCutOffDate !== null && (
                  <Stat
                    align="right"
                    label={t("cutOff")}
                    value={format.dateTime(
                      civilDateToDate(row.nextCutOffDate),
                      { day: "numeric", month: "short" },
                    )}
                  />
                )}
              </Flex>
            )}
            {cupoMissing && (
              <Flex direction="column" align="start">
                <Text size="1" color="gray">
                  {t("cupoMissing")}
                </Text>
                {onChangeLimit && (
                  <Button type="button" tap variant="ghost" size="2" color="gray" onClick={onChangeLimit}>
                    {t("cupoChange")}
                  </Button>
                )}
              </Flex>
            )}
            {!cupoMissing && row.availableCreditCents !== null && (
              <Text size="1" color="gray">
                {row.creditLimitCents !== null && row.availableCreditCents > row.creditLimitCents
                  ? t("availableCreditFavour", {
                      amount: moneyText(row.creditLimitCents, row.currency, locale),
                      favour: moneyText(row.availableCreditCents - row.creditLimitCents, row.currency, locale),
                    })
                  : t("availableCredit", {
                      amount: moneyText(row.availableCreditCents, row.currency, locale),
                    })}
              </Text>
            )}
          </>
        )}

        {!cupoMissing && onChangeLimit && (
          <Flex>
            <Button type="button" tap variant="ghost" size="2" color="gray" onClick={onChangeLimit}>
              {t("cupoChange")}
            </Button>
          </Flex>
        )}

        <CardActions accountId={row.accountId} loan={row.subtype === "loan"} onPay={onPay} />
      </Flex>
    </Card>
  );
}

function InstallmentCard({
  row,
  onPay,
}: {
  row: OverviewCard;
  onPay?: () => void;
}) {
  const moneyText = useMoneyText();
  const t = useTranslations("debts");
  const format = useFormatter();
  const locale = useLocale() as Locale;

  // The next payment is the minimum, with no instalment added to it (RF-136): the same
  // figure the desktop table's «Pago mínimo» column reads.
  const dueCents = row.minimumPaymentCents ?? 0;
  const instalment = row.nextInstalment;

  return (
    <Card>
      <Flex direction="column" gap="3">
        <CardHead
          icon={CalendarDays}
          tint="amber"
          name={row.name}
          personal={row.personal}
          foreignOwner={row.foreignOwner}
          ownerName={row.ownerName}
          paidBy={row.paidBy}
          meta={t("installmentMeta")}
          currency={row.currency}
          owedCents={row.owedCents}
          creditCents={row.creditCents}
          otherOwed={row.otherOwed}
        />

        <Separator size="4" />
        <Flex justify="between" gap="3">
          <Stat
            label={t("dueInstallments")}
            value={moneyText(instalment?.amountCents ?? dueCents, row.currency, locale)}
          />
          {instalment !== null ? (
            <Stat
              align="right"
              label={t(instalment.dueOn < todayInBogota() ? "instalmentOverdue" : "instalmentNumber", { number: instalment.number })}
              value={format.dateTime(civilDateToDate(instalment.dueOn), { day: "numeric", month: "short" })}
            />
          ) : row.nextDueDate !== null && (
            <Stat
              align="right"
              label={t("dueDate")}
              value={format.dateTime(civilDateToDate(row.nextDueDate), {
                day: "numeric",
                month: "short",
              })}
            />
          )}
        </Flex>

        <CardActions accountId={row.accountId} loan={row.subtype === "loan"} onPay={onPay} />
      </Flex>
    </Card>
  );
}

function NoTermsCard({
  debt,
  onComplete,
  onChangeLimit,
  onPay,
}: {
  debt: {
    accountId: string;
    name: string;
    subtype: string;
    personal: boolean;
    foreignOwner: boolean;
    ownerName: string | null;
    currency: CurrencyCode;
    owedCents: number;
    creditCents: number;
    otherOwed: DebtPocket[];
    paidBy: string | null;
  };
  // Absent for a caller who cannot write the debt: the head already says what it
  // lacks, and the invitation would only lead to a refusal.
  onComplete?: () => void;
  // Present for a writable card: «Falta el cupo» opens the cupo dialog.
  onChangeLimit?: () => void;
  onPay?: () => void;
}) {
  const t = useTranslations("debts");

  return (
    <Card>
      <Flex direction="column" gap="3">
        <CardHead
          icon={CircleAlert}
          tint="amber"
          name={debt.name}
          personal={debt.personal}
          foreignOwner={debt.foreignOwner}
          ownerName={debt.ownerName}
          paidBy={debt.paidBy}
          meta={t("noTermsMeta")}
          currency={debt.currency}
          owedCents={debt.owedCents}
          creditCents={debt.creditCents}
          otherOwed={debt.otherOwed}
        />
        {debt.subtype === "card" &&
          (onChangeLimit ? (
            <Flex>
              <Button type="button" tap variant="ghost" size="1" color="gray" onClick={onChangeLimit}>
                {t("cupoMissing")}
              </Button>
            </Flex>
          ) : (
            <Text size="1" color="gray">
              {t("cupoMissing")}
            </Text>
          ))}
        {onComplete && (
          <Flex>
            <Button type="button" variant="soft" size="1" onClick={onComplete}>
              {t("completeTerms")}
            </Button>
          </Flex>
        )}
        <CardActions accountId={debt.accountId} loan={debt.subtype === "loan"} onPay={onPay} />
      </Flex>
    </Card>
  );
}
