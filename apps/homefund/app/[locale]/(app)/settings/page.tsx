import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

// Ajustes is the sheet the sidebar row and the person's row open, so an old link to
// the screen lands on the first list it held.
export default async function SettingsPage(
  props: PageProps<"/[locale]/settings">,
) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  redirect({ href: "/settings/accounts", locale });
}
