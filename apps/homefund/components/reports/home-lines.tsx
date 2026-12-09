import { useFormatter, useTranslations } from "next-intl";

import { Card, Flex, Heading, Money, Text, TextLink } from "@/components/ui";
import type { HomeAhead } from "@/db/queries/home-lines";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate, todayInBogota } from "@/lib/dates";

// A figure drawn inside a translated sentence.
function figure(cents: number, currency: string) {
  const Figure = () => <Money minor={cents} currency={currency as CurrencyCode} size="inherit" signed={false} />;
  return Figure;
}

function useShortDate() {
  const format = useFormatter();
  return (date: string) => format.dateTime(civilDateToDate(date), { day: "numeric", month: "short" });
}

/**
 * Inicio's «Este mes pagas $X»: each card's statement total with its due date and its minimum in parentheses, each
 * loan's cuotas, the planned payments and the runs of the repeating plans of the month, soonest first; what is past
 * its day reads in red and says «venció». A card with no statement of this month says its extract is missing.
 * The total never adds two currencies (RF-124).
 */
export function PaysLine({
  ahead,
  names,
}: {
  ahead: Pick<HomeAhead, "cards" | "loans" | "payments" | "rules">;
  names: Record<string, string>;
}) {
  const t = useTranslations("dashboard");
  const shortDate = useShortDate();

  const today = todayInBogota();
  const rows = [
    ...ahead.cards.map((card) => ({ kind: "card" as const, key: card.accountId, dueDate: card.dueDate, card })),
    ...ahead.loans.map((loan) => ({ kind: "loan" as const, key: `${loan.accountId}:${loan.number ?? 0}`, dueDate: loan.dueDate as string | null, loan })),
    ...ahead.payments.map((payment) => ({ kind: "payment" as const, key: payment.id, dueDate: payment.dueDate as string | null, payment })),
    ...ahead.rules.map((rule) => ({ kind: "rule" as const, key: rule.id, dueDate: rule.dueDate as string | null, rule })),
  ].sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));

  const totals = new Map<string, number>();
  for (const row of rows) {
    const [currency, cents] =
      row.kind === "card"
        ? [row.card.currency, row.card.totalCents ?? 0]
        : row.kind === "loan"
          ? [row.loan.currency, row.loan.amountCents]
          : row.kind === "rule"
            ? [row.rule.currency, row.rule.amountCents]
            : [row.payment.currency, row.payment.amountCents];
    if (cents > 0) totals.set(currency, (totals.get(currency) ?? 0) + cents);
  }
  const missing = ahead.cards.some((card) => card.totalCents === null);

  return (
    <Card size="2" data-line="pays">
      <Flex direction="column" gap="1">
        {rows.length === 0 ? (
          <Text size="3" weight="medium">
            {t("paysNone")}
          </Text>
        ) : totals.size === 0 ? (
          <Heading as="h2" size="4">
            {t("paysTitleUnknown")}
          </Heading>
        ) : (
          [...totals]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currency, cents]) => (
              <Heading as="h2" size="4" key={currency}>
                {t.rich("paysTitle", { amount: figure(cents, currency) })}
              </Heading>
            ))
        )}

        {rows.map((row) => {
          const late = row.dueDate !== null && row.dueDate < today;
          const color = late ? "red" : undefined;
          if (row.kind === "card") {
            const name = names[row.card.accountId] ?? "";
            return (
              <TextLink key={row.key} href={`/planning/debts/${row.card.accountId}`} size="2" color={color} flow>
                {row.card.totalCents === null
                  ? row.dueDate === null
                    ? t("paysCardNoStatementNoDate", { name })
                    : t("paysCardNoStatement", { name, date: shortDate(row.dueDate) })
                  : t.rich(late ? "paysCardOverdue" : row.card.minimumCents === null ? "paysCard" : "paysCardMinimum", {
                      name,
                      amount: figure(row.card.totalCents, row.card.currency),
                      minimum: figure(row.card.minimumCents ?? 0, row.card.currency),
                      date: shortDate(row.dueDate as string),
                    })}
              </TextLink>
            );
          }
          if (row.kind === "loan") {
            return (
              <TextLink key={row.key} href={`/planning/debts/${row.loan.accountId}`} size="2" color={color} flow>
                {t.rich(row.loan.number === null ? (late ? "paysPaymentOverdue" : "paysPayment") : late ? "paysLoanOverdue" : "paysLoan", {
                  name: row.loan.name,
                  number: row.loan.number ?? 0,
                  amount: figure(row.loan.amountCents, row.loan.currency),
                  date: shortDate(row.loan.dueDate),
                })}
              </TextLink>
            );
          }
          const one = row.kind === "rule" ? row.rule : row.payment;
          return (
            <TextLink key={row.key} href={row.kind === "rule" ? "/planning/recurring" : "/planning/upcoming"} size="2" color={color} flow>
              {t.rich(late ? "paysPaymentOverdue" : "paysPayment", {
                name: one.description ?? t("dueNoName"),
                amount: figure(one.amountCents, one.currency),
                date: shortDate(one.dueDate),
              })}
            </TextLink>
          );
        })}

        {missing && (
          <Text size="2" color="gray">
            {t("paysMissing")}
          </Text>
        )}
      </Flex>
    </Card>
  );
}
