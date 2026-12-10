import { hasLocale } from "next-intl";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { SubscriptionsScreen } from "@/components/planning/subscriptions-screen";
import { Page } from "@/components/ui";
import { listSubscriptions } from "@/db/queries/subscriptions";
import { routing } from "@/i18n/routing";

export async function generateMetadata(
  props: PageProps<"/[locale]/planning/subscriptions">,
): Promise<Metadata> {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "subscriptions" });

  return { title: t("title") };
}

// RF-370: the charges HomeFund finds repeating, to confirm as a rule or dismiss. «Lo que viene» stays what the
// person scheduled (RF-340).
export default async function SubscriptionsPage(
  props: PageProps<"/[locale]/planning/subscriptions">,
) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <Page>
      <SubscriptionsScreen subscriptions={await listSubscriptions()} />
    </Page>
  );
}
