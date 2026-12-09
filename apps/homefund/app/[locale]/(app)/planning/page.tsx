import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

// Planeación had a hub that repeated its four pages; «Lo que viene» is where it now opens.
export default async function PlanningRedirect(props: PageProps<"/[locale]/planning">) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();

  redirect({ href: "/planning/upcoming", locale });
}
