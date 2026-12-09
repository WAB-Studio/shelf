import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { MONTH_PATTERN } from "@/lib/dates";

// «Revisar el mes» is a section of Reportes now: the old address lands on the month it named, or the current one.
export default async function MonthReviewRedirect(props: PageProps<"/[locale]/reports/review">) {
  const [{ locale }, { month }] = await Promise.all([props.params, props.searchParams]);
  if (!hasLocale(routing.locales, locale)) notFound();

  return redirect({
    href: typeof month === "string" && MONTH_PATTERN.test(month) ? { pathname: "/reports", query: { month } } : "/reports",
    locale,
  });
}
