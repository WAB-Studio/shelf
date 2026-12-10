"use client";

import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { civilDateToDate, todayInBogota } from "@/lib/dates";
import { usePathname, useRouter } from "@/i18n/navigation";

import {
  BarChart,
  Box,
  CategoryTile,
  EmptyState,
  Flex,
  Heading,
  ScreenHeader,
  Disc,
  MonthStepper,
  Money,
  PlainLink,
  ProportionBar,
  ReportCard,
  ReportRow,
  Text,
  TextLink,
} from "@/components/ui";
import type { BarChartDatum } from "@/components/ui";
import type { CategoryExpense } from "@/db/queries/reports/expenses-by-category";
import type { MonthFlow } from "@/db/queries/reports/monthly-flow";
import type { PersonExpense } from "@/db/queries/reports/spending-for-person";
import type { ReportsData } from "@/db/queries/reports/reports-screen";
import type { MemberContributionNamed } from "@/db/queries/reports/reports-screen";
import type { CurrencyCode } from "@/lib/currency";
import { scopedCategoryName } from "@/lib/fund/category-names";
import { averageOfActive, chartColor, shares } from "@/lib/fund/glance";
import type { Locale } from "@/lib/locales";
import { useCompactMoneyText, useMoneyText } from "@/lib/use-privacy";

// The two flow series carry the skin's colours: lime for what comes in, light
// indigo for what goes out. Red is kept for what was exceeded.
const SERIES_COLORS = {
  income: "var(--lime-9)",
  expense: "var(--violet-9)",
} as const;

// The title and the month it reads.
function ReportsHead({ title, month }: { title: string; month: string }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Flex direction="column" gap="2">
      <ScreenHeader title={title} />
      <MonthStepper
        align="start"
        month={month}
        onChange={(next) => router.push({ pathname, query: { month: next } }, { scroll: false })}
        nextDisabled={month >= todayInBogota().slice(0, 7)}
      />
    </Flex>
  );
}

/**
 * The reports screen: this month's expenses by category (largest first, RF-34),
 * the six-month income-vs-expense trend (RF-35) and each member's net contribution
 * to the group pot (RF-66) — the pot itself never a contributor (RF-67). Every
 * figure arrives already derived and stays an integer in the stored scale; the
 * reading is `Money`'s. Recharts lives behind the `BarChart` primitive alone.
 *
 * Every band on this screen is drawn once per currency and says which one it
 * counts (RF-124): two currencies are two breakdowns, two charts and two
 * contribution lists, and no series ever holds a bar from both.
 */
export function ReportsScreen({
  data,
  month,
  standouts,
}: {
  data: ReportsData;
  month: string;
  // What stands out in the month, drawn under the head when something does.
  standouts: ReactNode;
}) {
  const t = useTranslations("reports");

  const { expensesByCategory, sixMonthFlow, spendingForPersons } = data;

  return (
    <Flex direction="column" gap="5">
      <ReportsHead title={t("title")} month={month} />
      {standouts}

      {/* The phone's stack, unedited: category rows, chart, contributions, in
          that reading order. Hidden from `md` up, where the desktop row
          below takes over (RF-19). */}
      <Box display={{ initial: "block", md: "none" }}>
        <Flex direction="column" gap="6">
          <Flex direction="column" gap="3" asChild>
            <section>
              <Heading as="h2" size="4">{t("byCategoryTitle")}</Heading>
              <ExpenseBands expenses={expensesByCategory} months={sixMonthFlow} monthStart={`${month}-01`} month={month} />
            </section>
          </Flex>

          <Flex direction="column" gap="3" asChild>
            <section>
              <Heading as="h2" size="4">{t("comparisonTitle")}</Heading>
              {byCurrency(sixMonthFlow).map(([currency, months], _index, all) => (
                <CurrencyTrend key={currency} currency={currency} months={months} named={all.length > 1} />
              ))}
            </section>
          </Flex>

          {data.hasGroup && (
            <Flex direction="column" gap="3" asChild>
              <section>
                <Heading as="h2" size="4">{t("contributionsTitle")}</Heading>
                <ContributionsBody data={data} />
              </section>
            </Flex>
          )}

          {spendingForPersons.length > 0 && (
            <Flex direction="column" gap="3" asChild>
              <section>
                <Heading as="h2" size="4">{t("forPersonTitle")}</Heading>
                <ForPersonBody rows={spendingForPersons} />
              </section>
            </Flex>
          )}
        </Flex>
      </Box>

      {/* The laptop's three cards: the trend full width, then category and
          contributions sharing a row. Same queries, same `CurrencyTrend` and
          `ContributionRow` the phone draws from — no figure is fetched twice
          and the chart keeps the props it always had (RF-34, RF-35, RF-66,
          RF-67). */}
      <Box display={{ initial: "none", md: "block" }}>
        <Flex direction="column" gap="5">
          <Flex direction="column" gap="5">
            <ReportCard>
              <Heading as="h2" size="4">{t("comparisonTitle")}</Heading>
              {byCurrency(sixMonthFlow).map(([currency, months], _index, all) => (
                <CurrencyTrend key={currency} currency={currency} months={months} named={all.length > 1} />
              ))}
            </ReportCard>

            {/* With no fund there is nothing to share the row with: the categories take the whole width. */}
            {data.hasGroup ? (
              <ReportRow>
                <ReportCard>
                  <Heading as="h2" size="4">{t("byCategoryTitle")}</Heading>
                  <ExpenseBands expenses={expensesByCategory} months={sixMonthFlow} monthStart={`${month}-01`} month={month} />
                </ReportCard>
                <ReportCard>
                  <Heading as="h2" size="4">{t("contributionsTitle")}</Heading>
                  <ContributionsBody data={data} />
                </ReportCard>
              </ReportRow>
            ) : (
              <ReportCard>
                <Heading as="h2" size="4">{t("byCategoryTitle")}</Heading>
                <ExpenseBands expenses={expensesByCategory} months={sixMonthFlow} monthStart={`${month}-01`} month={month} />
              </ReportCard>
            )}

            {spendingForPersons.length > 0 && (
              <ReportCard>
                <Heading as="h2" size="4">{t("forPersonTitle")}</Heading>
                <ForPersonBody rows={spendingForPersons} />
              </ReportCard>
            )}
          </Flex>
        </Flex>
      </Box>
    </Flex>
  );
}

// Rows regrouped into the currencies they arrived in, each group keeping the
// order the query gave it. The one shape every band on this screen draws from:
// a group is what a figure, a bar or a legend counts, and two are never added.
function byCurrency<T extends { currency: CurrencyCode }>(
  rows: T[],
): [CurrencyCode, T[]][] {
  const groups = new Map<CurrencyCode, T[]>();
  for (const row of rows) {
    const group = groups.get(row.currency);
    if (group) group.push(row);
    else groups.set(row.currency, [row]);
  }

  return [...groups];
}

// The expenses by category, one band per currency, each closed by that
// currency's «Descuadre del mes» line when the month has one (RF-124). A currency
// whose only figure is its adjustment still gets a band to say what it counts.
function ExpenseBands({
  expenses,
  months,
  monthStart,
  month,
}: {
  expenses: CategoryExpense[];
  months: MonthFlow[];
  // The chosen month, whose adjustment closes each band.
  monthStart: string;
  // The same month as `YYYY-MM`, which a row's link narrows Movimientos to.
  month: string;
}) {
  const [year, number] = month.split("-").map(Number);
  const to = `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, "0")}`;
  const t = useTranslations("reports");
  const tKey = useTranslations();

  // The chosen month per currency; the chart never draws the adjustment.
  const adjustments = new Map<CurrencyCode, MonthFlow>();
  for (const [currency, rows] of byCurrency(months)) {
    const chosen = rows.find((row) => row.monthStart === monthStart);
    if (chosen && chosen.adjustmentCents !== 0) adjustments.set(currency, chosen);
  }

  const bands = new Map<CurrencyCode, CategoryExpense[]>(byCurrency(expenses));
  for (const currency of adjustments.keys()) {
    if (!bands.has(currency)) bands.set(currency, []);
  }

  if (bands.size === 0) {
    return (
      <Text size="2" color="gray">
        {t("byCategoryEmpty")}
      </Text>
    );
  }

  return [...bands].map(([currency, rows]) => {
    const adjustment = adjustments.get(currency);
    const percents = shares(rows.map((row) => row.totalCents));

    return (
      <Flex key={currency} direction="column" gap="3">
        <Text size="2" color="gray">
          {t("inCurrency", { currency })}
        </Text>
        {rows.map((row, index) => (
          <PlainLink
            key={row.categoryId}
            href={{ pathname: "/movements", query: { category: row.categoryId, from: monthStart, to, type: "expense" } }}
          >
            <Flex align="center" gap="3" minHeight="44px">
              <CategoryTile color={row.color ?? chartColor(row.categoryId)} size={28} name={row.name} />
              <Flex direction="column" gap="1" flexGrow="1" minWidth="0">
                <Flex justify="between" gap="3" align="baseline">
                  <Text as="div" size="3" truncate>
                    {scopedCategoryName(row.name, row.scope, (name) =>
                      tKey("categories.fundMark", { name }),
                    )}
                  </Text>
                  <Text size="3" weight="medium">
                    <Money
                      minor={row.totalCents}
                      currency={row.currency}
                      signed={false}
                      size="inherit"
                    />
                  </Text>
                </Flex>
                <ProportionBar
                  aria-label={t("shareLabel", { pct: percents[index] })}
                  segments={[
                    { key: row.categoryId, value: percents[index], color: row.color ?? chartColor(row.categoryId) },
                  ]}
                  total={100}
                  height={8}
                />
              </Flex>
              {/* A fixed track, so every bar ends where the others do whatever its share reads. */}
              <Box width="48px" flexShrink="0">
                <Text as="div" size="2" color="gray" align="right">
                  {percents[index] === 0 ? t("shareLessThanOne") : t("sharePct", { pct: percents[index] })}
                </Text>
              </Box>
            </Flex>
          </PlainLink>
        ))}
        {adjustment && (
          <Flex align="center" gap="3">
            <Box asChild flexGrow="1" minWidth="0">
              <Text as="div" size="3" truncate>
                {t("monthAdjustment")}
              </Text>
            </Box>
            <Text size="3" weight="medium">
              <Money
                minor={adjustment.adjustmentCents}
                currency={adjustment.currency}
                signed="always"
                size="inherit"
              />
            </Text>
          </Flex>
        )}
      </Flex>
    );
  });
}

// One currency's six-month trend: its own chart and its own legend, named by the currency above them, so no bar is
// read against a figure from another one (RF-35, RF-124). The legend lists only the series with a bar, and the note
// on the months with nothing sits right under the chart it applies to.
function CurrencyTrend({
  currency,
  months,
  named,
}: {
  currency: CurrencyCode;
  months: MonthFlow[];
  // A fund holding two currencies names each chart; one is already named by the page.
  named: boolean;
}) {
  const moneyText = useMoneyText();
  const compactMoneyText = useCompactMoneyText();
  const t = useTranslations("reports");
  const format = useFormatter();
  const locale = useLocale() as Locale;

  const inCurrency = t("inCurrency", { currency });

  // Oldest-first months, each flat as the two-series shape the chart wants; the
  // label is the month's short name in the active locale.
  const chartData: BarChartDatum[] = months.map((month) => ({
    label: format.dateTime(civilDateToDate(month.monthStart), { month: "short" }),
    series: [
      { key: "income", valueCents: month.incomeCents },
      { key: "expense", valueCents: month.expenseCents },
    ],
  }));

  // A window with nothing in it would draw axes and no bar.
  if (months.every((month) => month.incomeCents === 0 && month.expenseCents === 0)) {
    return (
      <EmptyState
        variant="filtered"
        title={t("comparisonEmpty")}
        description={t("comparisonEmptyHint", { currency })}
      />
    );
  }

  const average = averageOfActive(months.map((month) => month.expenseCents));
  const hasIncome = months.some((month) => month.incomeCents > 0);
  const hasExpense = months.some((month) => month.expenseCents > 0);
  const emptyMonths = months
    .filter((month) => month.incomeCents === 0 && month.expenseCents === 0)
    .map((month) => format.dateTime(civilDateToDate(month.monthStart), { month: "long" }));

  return (
    <Flex direction="column" gap="3">
      {named && (
        <Text size="2" color="gray">
          {inCurrency}
        </Text>
      )}
      <BarChart
        data={chartData}
        seriesColors={{
          ...(hasIncome ? { income: SERIES_COLORS.income } : {}),
          ...(hasExpense ? { expense: SERIES_COLORS.expense } : {}),
        }}
        height={hasIncome ? 240 : 190}
        formatValue={(cents) => compactMoneyText(cents, currency, locale)}
        averageCents={average}
        aria-label={`${t("comparisonTitle")} ${inCurrency}`}
      />
      <Flex gap="4" wrap="wrap">
        {hasIncome && <LegendItem color={SERIES_COLORS.income} label={t("legendIncome")} />}
        {hasExpense && <LegendItem color={SERIES_COLORS.expense} label={t("legendExpense")} />}
        {average !== null && (
          <Text size="2" color="gray">
            {t("legendAverage", { amount: moneyText(average, currency, locale) })}
          </Text>
        )}
      </Flex>
      {emptyMonths.length > 0 && (
        <Text size="2" color="gray">
          {t("emptyMonths", { months: format.list(emptyMonths, { type: "conjunction" }) })}
        </Text>
      )}
    </Flex>
  );
}

// A colour dot beside its series name.
function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <Flex align="center" gap="2">
      <Disc size={12} surface={color} />
      <Text size="2" color="gray">
        {label}
      </Text>
    </Flex>
  );
}

// Who put in what, then what the fund spent and what its cash holds, so the
// month reads as a whole: contributions and spending have no reason to match
// (`docs/FLOWS.md` §4). Each figure is one currency's and never added to another's.
function ContributionsBody({ data }: { data: ReportsData }) {
  const t = useTranslations("reports");
  const { contributions, fundCash, fundSpending, unassigned, spendingByMaker, hasGroup } = data;

  if (!hasGroup) {
    return (
      <Text size="2" color="gray">
        {t("noGroup")}
      </Text>
    );
  }

  const pot = new Map<CurrencyCode, { spentCents: number; cashCents: number | null }>();
  for (const row of fundSpending) {
    const figure = pot.get(row.currency) ?? { spentCents: 0, cashCents: null };
    figure.spentCents += row.spentCents;
    pot.set(row.currency, figure);
  }
  for (const cash of fundCash) {
    const figure = pot.get(cash.currency) ?? { spentCents: 0, cashCents: null };
    figure.cashCents = cash.balanceCents;
    pot.set(cash.currency, figure);
  }

  return (
    <>
      {contributions.length === 0 && unassigned.length === 0 ? (
        <Text size="2" color="gray">
          {t("contributionsEmpty")}
        </Text>
      ) : (
        [...new Set([...contributions, ...unassigned].map((row) => row.currency))].map(
          (currency) => (
            <Flex key={currency} direction="column" gap="3">
              <Text size="2" color="gray">
                {t("inCurrency", { currency })}
              </Text>
              {contributions
                .filter((row) => row.currency === currency)
                .map((row) => (
                  <ContributionRow key={`${row.memberId}|${row.currency}`} row={row} />
                ))}
              {unassigned
                .filter((row) => row.currency === currency)
                .map((row) => (
                  <PotRow key="unassigned" label={t("unassigned")}>
                    <Money minor={row.incomeCents} currency={currency} size="inherit" />
                  </PotRow>
                ))}
            </Flex>
          ),
        )
      )}
      {[...pot].map(([currency, figure]) => (
        <Flex key={currency} direction="column" gap="2">
          <Text size="2" color="gray">
            {t("potIn", { currency })}
          </Text>
          <PotRow label={t("potSpent")}>
            <Money minor={figure.spentCents} currency={currency} signed={false} size="inherit" />
          </PotRow>
          {figure.cashCents !== null && (
            <PotRow label={t("potCash")}>
              <Money minor={figure.cashCents} currency={currency} size="inherit" />
            </PotRow>
          )}
        </Flex>
      ))}
      {[...new Set(spendingByMaker.map((row) => row.currency))].map((currency) => (
        <Flex key={currency} direction="column" gap="2">
          <Text size="2" color="gray">
            {t("spendingByMakerIn", { currency })}
          </Text>
          {spendingByMaker
            .filter((row) => row.currency === currency)
            .map((row) => (
              <PotRow key={row.memberId ?? "household"} label={row.name ?? t("madeByHousehold")}>
                <Money minor={row.spentCents} currency={currency} signed={false} size="inherit" />
              </PotRow>
            ))}
        </Flex>
      ))}
      {unassigned.length > 0 && (
        <Text size="1" color="gray">
          {t("contributionsNote")}
        </Text>
      )}
    </>
  );
}

// What was spent for each person in the month, one list per currency; a name opens Movimientos already
// narrowed to that person (RF-242). The spending is the payer's own: no row here is a debt.
function ForPersonBody({ rows }: { rows: PersonExpense[] }) {
  const t = useTranslations("reports");

  return (
    <>
      {byCurrency(rows).map(([currency, group]) => (
        <Flex key={currency} direction="column" gap="2">
          <Text size="2" color="gray">
            {t("forPersonIn", { currency })}
          </Text>
          {group.map((row) => (
            <PotRow
              key={`${row.personId}|${currency}`}
              label={
                <TextLink href={{ pathname: "/movements", query: { person: row.personId } }} size="3">
                  {row.name}
                </TextLink>
              }
            >
              <Money minor={row.spentCents} currency={currency} signed={false} size="inherit" />
            </PotRow>
          ))}
        </Flex>
      ))}
    </>
  );
}

function PotRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Flex align="center" gap="3">
      <Box asChild flexGrow="1" minWidth="0">
        <Text as="div" size="3" truncate>
          {label}
        </Text>
      </Box>
      <Text size="3" weight="medium">
        {children}
      </Text>
    </Flex>
  );
}

// One member's net contribution to the pot, in the currency the pot received;
// the caller's own row wears the self label when it carries no name.
function ContributionRow({ row }: { row: MemberContributionNamed }) {
  const t = useTranslations();

  const name = row.isSelf && row.name === null ? t("members.you") : row.name ?? t("members.you");

  return (
    <Flex align="center" gap="3">
      <Box asChild flexGrow="1" minWidth="0">
        <Text as="div" size="3" truncate>
          {name}
        </Text>
      </Box>
      <Text size="3" weight="medium">
        <Money minor={row.contributionCents} currency={row.currency} size="inherit" />
      </Text>
    </Flex>
  );
}
