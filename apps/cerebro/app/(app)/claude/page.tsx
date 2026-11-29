import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Title } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("claude") };
}

// A placeholder: another module fills it.
export default async function ClaudePage() {
  const t = await getTranslations("nav");
  return <Title>{t("claude")}</Title>;
}
