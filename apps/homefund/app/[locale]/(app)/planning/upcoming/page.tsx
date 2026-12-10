import { hasLocale } from "next-intl";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, unstable_rethrow } from "next/navigation";

import { UpcomingScreen } from "@/components/planning/upcoming-screen";
import { PaysLine } from "@/components/reports/home-lines";
import { Page } from "@/components/ui";
import { getDebtsScreenData } from "@/db/queries/debts-screen";
import { getHomeAhead, getUpcomingDebts } from "@/db/queries/home-lines";
import { listPlannedPayments } from "@/db/queries/planned-payments";
import {
  countUnreviewedGenerated,
  listRecurringRules,
} from "@/db/queries/recurring-rules";
import { getTransactionFormOptions } from "@/db/queries/transaction-form";
import { routing } from "@/i18n/routing";
import { accountNamesById } from "@/lib/fund/account-names";

export async function generateMetadata(
  props: PageProps<"/[locale]/planning/upcoming">,
): Promise<Metadata> {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "upcoming" });

  return { title: t("title") };
}

export default async function UpcomingPage(
  props: PageProps<"/[locale]/planning/upcoming">,
) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const [payments, rules, unreviewedCount, options, debts, debtsData, ahead, tOwnership] = await Promise.all([
    listPlannedPayments({ status: "pending" }),
    listRecurringRules(),
    countUnreviewedGenerated(),
    getTransactionFormOptions(),
    getUpcomingDebts(),
    getDebtsScreenData({ withoutForeign: true }),
    // «Este mes pagas» leads the page (it moved here from Inicio); a failed read drops the card, never the page.
    getHomeAhead().catch((error: unknown) => {
      unstable_rethrow(error);
      console.error("getHomeAhead", error);
      return null;
    }),
    getTranslations("ownership"),
  ]);

  const accountNames = accountNamesById(
    options.accountDirectory,
    (name) => (name ? tOwnership("of", { name }) : tOwnership("ofSomeone")),
    (account, owner) => tOwnership("accountOf", { account, owner }),
  );

  return (
    <Page>
      <UpcomingScreen
        payments={payments}
        rules={rules}
        debts={debts}
        payment={{ withTerms: debtsData.withTerms, withoutTerms: debtsData.withoutTerms, payFrom: debtsData.payFrom }}
        unreviewedCount={unreviewedCount}
        options={options}
        summary={ahead && <PaysLine ahead={ahead} names={Object.fromEntries(accountNames)} />}
      />
    </Page>
  );
}
