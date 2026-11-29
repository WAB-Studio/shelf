import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Title } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("notes") };
}

// A placeholder: another module fills it.
export default async function NotesPage() {
  const t = await getTranslations("pages");
  return <Title>{t("notes")}</Title>;
}
