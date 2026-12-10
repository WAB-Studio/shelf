import { ChevronDown } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Card, Heading, Money, TextLink } from "@/components/ui";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate } from "@/lib/dates";
import type { FixItem } from "@/lib/fund/home-lines";

import styles from "./fix-lines.module.css";

function figure(cents: number, currency: string) {
  const Figure = () => <Money minor={cents} currency={currency as CurrencyCode} size="inherit" />;
  return Figure;
}

// The share of a budget already spent, whole.
function percent(spentCents: number, limitCents: number): number {
  return Math.floor((spentCents * 100) / limitCents);
}

/**
 * What is odd in the person's money, one line each and each a way into its fix: an account or pocket below zero,
 * deliveries in Bandeja, cuotas paid short, a payment past its day, a budget over or near its limit, a late goal,
 * automatic movements to confirm, a charge that repeated and accounts not counted. Nothing when nothing is odd.
 */
export function FixList({ items }: { items: FixItem[] }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const shortDate = (date: string) => format.dateTime(civilDateToDate(date), { day: "numeric", month: "short" });
  const monthName = (month: string) => format.dateTime(civilDateToDate(`${month}-01`), { month: "long" });

  return (
    <>
      {items.map((item) => {
        switch (item.kind) {
          case "pocket":
            return (
              <TextLink key={`pocket:${item.pocketName}`} href="/settings/accounts" size="2" flow>
                {t.rich("fixPocket", { pocket: item.pocketName, amount: figure(item.shortCents, item.currency) })}
              </TextLink>
            );
          case "negative":
            return (
              <TextLink key={`negative:${item.name}`} href="/settings/accounts" size="2" flow>
                {t.rich("fixNegative", { name: item.name, amount: figure(item.cents, item.currency) })}
              </TextLink>
            );
          case "inbox":
            return (
              <TextLink key="inbox" href="/inbox" size="2" flow>
                {t("fixInbox", { count: item.count })}
              </TextLink>
            );
          case "short":
            return (
              <TextLink key={`short:${item.accountId}`} href={`/planning/debts/${item.accountId}`} size="2" flow>
                {t.rich("fixShort", {
                  name: item.name,
                  count: item.count,
                  amount: figure(item.shortCents, item.currency),
                })}
              </TextLink>
            );
          case "overdue":
            return (
              <TextLink key={`overdue:${item.accountId}`} href={`/planning/debts/${item.accountId}`} size="2" color="red" flow>
                {t.rich("fixOverdue", {
                  name: item.name,
                  number: item.number,
                  amount: figure(item.amountCents, item.currency),
                  date: shortDate(item.dueOn),
                })}
              </TextLink>
            );
          case "late":
            return (
              <TextLink key={`late:${item.id}`} href="/planning/upcoming" size="2" color="red" flow>
                {t.rich("fixLate", {
                  name: item.name ?? t("dueNoName"),
                  amount: figure(item.amountCents, item.currency),
                  date: shortDate(item.dueOn),
                })}
              </TextLink>
            );
          case "budget":
            return (
              <TextLink key={`budget:${item.id}`} href="/planning/budgets" size="2" color={item.over ? "red" : undefined} flow>
                {t.rich(item.over ? "fixBudgetOver" : "fixBudgetNear", {
                  name: item.name,
                  pct: percent(item.spentCents, item.limitCents),
                  spent: figure(item.spentCents, item.currency),
                  limit: figure(item.limitCents, item.currency),
                })}
              </TextLink>
            );
          case "goal":
            return (
              <TextLink key={`goal:${item.id}`} href="/planning/goals" size="2" flow>
                {t.rich(
                  item.pastDue
                    ? "fixGoalPastDue"
                    : item.requiredMonthlyCents === null
                      ? "fixGoalBehind"
                      : "fixGoalBehindPace",
                  {
                    name: item.name,
                    date: item.targetDate ? shortDate(item.targetDate) : "",
                    amount: figure(item.remainingCents, item.currency),
                    pace: figure(item.requiredMonthlyCents ?? 0, item.currency),
                  },
                )}
              </TextLink>
            );
          case "auto":
            return (
              <TextLink
                key="auto"
                href={{
                  pathname: "/movements",
                  query: { unreviewed: "1", ...(item.from && item.to ? { from: item.from, to: item.to } : {}) },
                }}
                size="2"
                flow
              >
                {t("fixAuto", { count: item.count })}
              </TextLink>
            );
          case "repeat":
            return (
              <TextLink
                key={`repeat:${item.categoryId}:${item.amountCents}`}
                href={{ pathname: "/movements", query: { category: item.categoryId, from: item.from, to: item.to } }}
                size="2"
                flow
              >
                {t.rich("fixRepeat", {
                  category: item.categoryName,
                  count: item.count,
                  month: monthName(item.month),
                  amount: figure(item.amountCents, item.currency),
                })}
              </TextLink>
            );
          case "review":
            return (
              <TextLink key="review" href={{ pathname: "/reports", query: { month: item.month } }} size="2" flow>
                {t("reviewLine", { month: monthName(item.month), count: item.count })}
              </TextLink>
            );
          case "reconcile":
            return (
              <TextLink key="reconcile" href="/settings/accounts/reconcile" size="2" flow>
                {t("reconcileNudgeLine", { count: item.count })}
              </TextLink>
            );
        }
      })}
    </>
  );
}

/** «Por arreglar» as Inicio's card, folded into one row that opens the list; nothing when the list is empty. */
export function FixLines({ items }: { items: FixItem[] }) {
  const t = useTranslations("dashboard");
  if (items.length === 0) return null;

  return (
    <Card size="2" data-line="fix" className={styles.card}>
      <details className={styles.root}>
        <summary className={styles.summary}>
          <Heading as="h2" size="3" weight="medium">
            {t("fixTitleCount", { count: items.length })}
          </Heading>
          <ChevronDown size={16} aria-hidden className={styles.chevron} />
        </summary>
        <div className={styles.body}>
          <FixList items={items} />
        </div>
      </details>
    </Card>
  );
}
