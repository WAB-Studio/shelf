import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

// The audit trail has no screen; the rows stay in the database and behind the tools.
export default async function AuditPage(props: PageProps<"/[locale]/settings/audit">) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  redirect({ href: "/settings/accounts", locale });
}
