import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Title } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("today") };
}

// A placeholder: another module fills it.
export default async function TodayPage() {
  const t = await getTranslations("pages");
  return <Title>{t("today")}</Title>;
}
