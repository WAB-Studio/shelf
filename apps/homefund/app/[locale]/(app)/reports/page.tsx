import { hasLocale } from "next-intl";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { ReportsScreen } from "@/components/reports/reports-screen";
import { Page } from "@/components/ui";
import { MonthStandouts } from "@/components/reports/month-standouts";
import { getMonthStandouts } from "@/db/queries/home-lines";
import { listCallerMembers } from "@/db/queries/group-members";
import { getSessionUser } from "@/db/session";
import { getReportsData } from "@/db/queries/reports/reports-screen";
import { routing } from "@/i18n/routing";
import { todayInBogota } from "@/lib/dates";
import { monthParamSchema } from "@/lib/validation/month";

export async function generateMetadata(
  props: PageProps<"/[locale]/reports">,
): Promise<Metadata> {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "reports" });

  return { title: t("title") };
}

export default async function ReportsPage(
  props: PageProps<"/[locale]/reports">,
) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  // A month that has not begun has nothing to read: it clamps to the current one.
  const requested = monthParamSchema.parse((await props.searchParams).month);
  const current = todayInBogota().slice(0, 7);
  const month = requested > current ? current : requested;

  const user = await getSessionUser();
  const [data, standouts, members] = await Promise.all([
    getReportsData(`${month}-01`),
    getMonthStandouts(month),
    user ? listCallerMembers(user.id, { archived: "all" }) : Promise.resolve([]),
  ]);

  // Who entered each of a twin's movements: a member's name, or the caller's own email.
  const creatorNames: Record<string, string> = user ? { [user.id]: user.email } : {};
  for (const member of members) if (member.userId) creatorNames[member.userId] = member.name;

  return (
    <Page>
      <ReportsScreen
        data={data}
        month={month}
        standouts={
          <MonthStandouts month={month} items={standouts.items} review={standouts.review} creatorNames={creatorNames} />
        }
      />
    </Page>
  );
}
