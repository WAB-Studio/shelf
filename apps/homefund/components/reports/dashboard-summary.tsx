"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  BandCard,
  BandCards,
  BandFigure,
  Button,
  Card,
  Dialog,
  Disc,
  Flex,
  Heading,
  Money,
  ProportionBar,
  SummaryBand,
  Text,
  TextLink,
} from "@/components/ui";
import type { MoneyTone } from "@/components/ui";
import type { MonthAdjustment } from "@/db/queries/home-lines";
import type { DashboardData } from "@/db/queries/reports/dashboard";
import type { OwnerNetWorthNamed } from "@/db/queries/reports/dashboard";
import type { CategoryExpense } from "@/db/queries/reports/expenses-by-category";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate } from "@/lib/dates";
import { scopedCategoryName } from "@/lib/fund/category-names";
import { topWithRest } from "@/lib/fund/glance";
import type { Holding } from "@/lib/fund/home-lines";

// How many categories the month's line names.
const TOP_CATEGORIES = 3;

/**
 * The home dashboard's headline: what is in the person's accounts as the big figure, the net worth under it
 * small and opening its sum, over a pill per owner (RF-88), the group counting as one bucket rather than split across its members
 * (RF-67); then the month in one line per currency, «Entró $X · salió $Y · $Z», with its three largest categories
 * under it, each a way into that category's movements. Every figure arrives already derived and stays an integer in the
 * stored scale; the reading is `Money`'s. No per-account balance list lives here.
 *
 * Nothing on this screen adds two currencies (RF-124): a fund holding both draws two net-worth figures, two chips
 * for the owner who holds both, and two month lines — each saying which currency it counts.
 */
export function DashboardSummary({
  data,
  holdings,
  adjustments,
  expenses,
  month,
}: {
  data: DashboardData;
  holdings: Holding[];
  // The month's expenses by category, the source of the three under each month line.
  expenses: CategoryExpense[];
  // The month the lines are for, as `YYYY-MM`.
  month: string;
  // The month's adjustments account by account, the rows the «Ajuste por cuadre» total is the sum of.
  adjustments: MonthAdjustment[];
}) {
  const t = useTranslations("dashboard");
  const { netWorth } = data;

  // The group reads before the members it holds; `sort` is stable, so the rest
  // keep the order the query gave them.
  const buckets = [...netWorth].sort(
    (a, b) => Number(b.bucket === "group") - Number(a.bucket === "group"),
  );

  return (
    <SummaryBand>
      <BandCards>
        <BandCard ratio={1.35} featured data-card="net">
          <Flex direction="column" gap="2">
            {holdings.map((holding) => (
              <Flex key={holding.currency} direction="column" gap="1">
                <Text size="2" color="gray">
                  {holdings.length > 1 ? t("haveLabelIn", { currency: holding.currency }) : t("haveLabel")}
                </Text>
                <BandFigure
                  minor={holding.haveCents}
                  currency={holding.currency}
                  tone={signTone(holding.haveCents)}
                />
                <NetWorthSum holding={holding} />
              </Flex>
            ))}

            {byCurrencyBuckets(buckets).map(([currency, owners]) => {
              // Only what is owned has a share of the bar; a bucket below zero is listed
              // beside it, with its sign.
              const owned = owners.filter((bucket) => bucket.netWorthCents > 0);
              const colorOf = (bucket: OwnerNetWorthNamed) =>
                bucket.netWorthCents > 0
                  ? OWNER_COLORS[owned.indexOf(bucket) % OWNER_COLORS.length]
                  : "var(--gray-9)";

              // One owner is the whole net worth the line under the figure already says: a share of nothing explains nothing.
              if (owners.length < 2) return null;

              return (
                <Flex key={currency} direction="column" gap="2">
                  <Text size="2" color="gray">
                    {t("ownerBarLabel", { currency })}
                  </Text>
                  {owned.length > 0 && (
                    <ProportionBar
                      aria-label={t("ownerBarLabel", { currency })}
                      segments={owned.map((bucket) => ({
                        key: bucketKey(bucket),
                        value: bucket.netWorthCents,
                        color: colorOf(bucket),
                      }))}
                    />
                  )}
                  <Flex gap="4" wrap="wrap">
                    {owners.map((bucket) => (
                      <Flex key={bucketKey(bucket)} align="center" gap="2">
                        <Disc size={10} surface={colorOf(bucket)} />
                        <Text size="2" color="gray">{bucketLabel(bucket, t)}</Text>
                        <Text size="2" weight="medium">
                          <Money
                            minor={bucket.netWorthCents}
                            currency={bucket.currency}
                            tone={signTone(bucket.netWorthCents)}
                            size="inherit"
                          />
                        </Text>
                      </Flex>
                    ))}
                  </Flex>
                </Flex>
              );
            })}
          </Flex>
        </BandCard>


      </BandCards>

      <MonthCard flows={data.monthFlow} expenses={expenses} adjustments={adjustments} month={month} />
    </SummaryBand>
  );
}

// The owners' colours from the skin palette: lime, light indigo, amber, mint,
// sky, lavender; never red.
const OWNER_COLORS = ["#c9d58f", "#b9b4ec", "#e6c37a", "#8ed4be", "#8cbeeb", "#d4b8e8"];

// The owner buckets regrouped per currency: a bar never mixes two of them (RF-124).
function byCurrencyBuckets(
  buckets: OwnerNetWorthNamed[],
): [CurrencyCode, OwnerNetWorthNamed[]][] {
  const groups = new Map<CurrencyCode, OwnerNetWorthNamed[]>();
  for (const bucket of buckets) {
    const group = groups.get(bucket.currency);
    if (group) group.push(bucket);
    else groups.set(bucket.currency, [bucket]);
  }
  return [...groups];
}

// A figure that can fall either way reads its sign off its own value: below zero
// it takes the expense's minus, at or above it the caller's own tone.
function signTone(cents: number, atOrAbove: MoneyTone = "plain"): MoneyTone {
  return cents < 0 ? "expense" : atOrAbove;
}

// A net-worth chip's stable key: the owner — a member's user id or the single
// group bucket — and the currency the chip counts, since an owner holding two
// wears one chip for each.
function bucketKey(bucket: OwnerNetWorthNamed): string {
  const owner =
    bucket.bucket === "group"
      ? `group:${bucket.groupId}`
      : `member:${bucket.ownerUserId}`;

  return `${owner}|${bucket.currency}`;
}

// The name a chip wears: the group's, a member's, or the self label for the
// caller's own personal-only bucket, which carries no name (RF-55).
function bucketLabel(
  bucket: OwnerNetWorthNamed,
  t: ReturnType<typeof useTranslations<"dashboard">>,
): string {
  if (bucket.bucket === "group") return bucket.name ?? t("groupLabel");
  if (bucket.isSelf && bucket.name === null) return t("selfLabel");
  return bucket.name ?? t("selfLabel");
}

// The month in a line per currency: what came in, what went out and what is left, then the largest categories.
function MonthCard({
  flows,
  expenses,
  adjustments,
  month,
}: {
  flows: DashboardData["monthFlow"];
  expenses: CategoryExpense[];
  adjustments: MonthAdjustment[];
  month: string;
}) {
  const t = useTranslations("dashboard");
  const tKey = useTranslations();
  const format = useFormatter();
  const monthName = format.dateTime(civilDateToDate(`${month}-01`), { month: "long" });
  const [year, number] = month.split("-").map(Number);
  const to = `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, "0")}`;

  // A currency with nothing in the month has no line, unless it is the only one.
  const active = flows.filter((flow) => flow.incomeCents !== 0 || flow.expenseCents !== 0 || flow.adjustmentCents !== 0);
  const shown = active.length > 0 ? active : flows.slice(0, 1);

  return (
    <Card size="2" data-line="month">
      <Flex direction="column" gap="3">
        <Flex justify="between" align="baseline" gap="3">
          <Heading as="h2" size="4">
            {t("monthTitle", { month: monthName })}
          </Heading>
          <TextLink href="/reports" size="2" weight="medium">
            {t("viewReports")}
          </TextLink>
        </Flex>

        {shown.map((flow) => {
          const { top } = topWithRest(
            expenses.filter((row) => row.currency === flow.currency),
            TOP_CATEGORIES,
          );

          return (
            <Flex key={flow.currency} direction="column" gap="1">
              <Text size="3" weight="medium">
                {t.rich("monthLine", {
                  income: () => <Money minor={flow.incomeCents} currency={flow.currency} signed={false} size="inherit" />,
                  expense: () => <Money minor={flow.expenseCents} currency={flow.currency} signed={false} size="inherit" />,
                  net: () => (
                    <Money
                      minor={flow.netCents}
                      currency={flow.currency}
                      tone={signTone(flow.netCents, "income")}
                      signed="always"
                      size="inherit"
                    />
                  ),
                })}
              </Text>
              {top.length > 0 && (
                <Flex gapX="4" gapY="1" wrap="wrap">
                  {top.map((row) => (
                    <TextLink
                      key={row.categoryId}
                      href={{ pathname: "/movements", query: { category: row.categoryId, from: `${month}-01`, to, type: "expense" } }}
                      size="2"
                    >
                      <Text color="gray">
                        {scopedCategoryName(row.name, row.scope, (name) => tKey("categories.fundMark", { name }))}{" "}
                        <Money minor={row.totalCents} currency={row.currency} size="inherit" signed={false} />
                      </Text>
                    </TextLink>
                  ))}
                </Flex>
              )}
              {flow.adjustmentCents !== 0 && (
                <AdjustmentStat flow={flow} rows={adjustments.filter((row) => row.currency === flow.currency)} />
              )}
            </Flex>
          );
        })}
      </Flex>
    </Card>
  );
}

// The net worth, small under the figure of what is in the accounts: a button that opens the sum it comes from.
function NetWorthSum({ holding }: { holding: Holding }) {
  const t = useTranslations("dashboard");
  const { currency, haveCents, owedToMeCents, owesCents, netCents } = holding;

  return (
    <Dialog.Root>
      <Flex justify="start">
        <Dialog.Trigger>
          <Button variant="ghost" color="gray" size="1" tap>
            {t.rich("netSeeLabel", {
              amount: () => <Money minor={netCents} currency={currency} size="inherit" />,
            })}
          </Button>
        </Dialog.Trigger>
      </Flex>
      <Dialog.Content>
        <Dialog.Title>{t("netTitle")}</Dialog.Title>
        <Flex direction="column" gap="3">
          <SumRow label={t("netHave")} minor={haveCents} currency={currency} />
          {owedToMeCents !== 0 && (
            <SumRow label={t("netOwedToMe")} minor={owedToMeCents} currency={currency} signed="always" />
          )}
          {owesCents !== 0 && <SumRow label={t("netOwes")} minor={-owesCents} currency={currency} signed="always" />}
          <SumRow label={t("netTotal")} minor={netCents} currency={currency} bold />
          <Flex justify="end">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray">
                {t("close")}
              </Button>
            </Dialog.Close>
          </Flex>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}

// One line of a sum: its words and its figure.
function SumRow({
  label,
  minor,
  currency,
  signed,
  bold,
}: {
  label: string;
  minor: number;
  currency: CurrencyCode;
  signed?: boolean | "always";
  bold?: boolean;
}) {
  return (
    <Flex justify="between" align="baseline" gap="3">
      <Text size="2" weight={bold ? "bold" : undefined}>
        {label}
      </Text>
      <Text size="2" weight={bold ? "bold" : "medium"}>
        <Money minor={minor} currency={currency} signed={signed} size="inherit" />
      </Text>
    </Flex>
  );
}

// «Ajuste por cuadre del mes»: the total, tappable, opening each account and what its count moved.
function AdjustmentStat({ flow, rows }: { flow: DashboardData["monthFlow"][number]; rows: MonthAdjustment[] }) {
  const t = useTranslations("dashboard");

  const stat = (
    <Text size="2" color="gray">
      {t("monthAdjustment")}{" "}
      <Money minor={flow.adjustmentCents} currency={flow.currency} tone="plain" signed="always" size="inherit" />
    </Text>
  );
  if (rows.length === 0) return stat;

  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button variant="ghost" color="gray" tap>
          {stat}
        </Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Title>{t("adjustmentTitle")}</Dialog.Title>
        <Flex direction="column" gap="3">
          <Text size="2" color="gray">
            {t("adjustmentHint")}
          </Text>
          {rows.map((row) => (
            <SumRow
              key={`${row.accountName}|${row.currency}`}
              label={row.accountName}
              minor={row.cents}
              currency={row.currency as CurrencyCode}
              signed="always"
            />
          ))}
          <SumRow label={t("adjustmentTotal")} minor={flow.adjustmentCents} currency={flow.currency} signed="always" bold />
          <Flex justify="end">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray">
                {t("close")}
              </Button>
            </Dialog.Close>
          </Flex>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
