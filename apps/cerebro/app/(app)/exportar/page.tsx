import { count, isNull, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ButtonLink, EmptyState, Stack, Text, Title } from "@/components/ui";
import { notes } from "@/db/schema";
import { withCerebroDb } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("export") };
}

export default async function ExportPage() {
  const [t, [counts]] = await Promise.all([
    getTranslations("export"),
    withCerebroDb((tx) =>
      tx
        .select({
          notes: count(),
          folders: sql<number>`count(distinct ${notes.folder}) filter (where ${notes.folder} <> '')`.mapWith(Number),
        })
        .from(notes)
        .where(isNull(notes.deletedAt)),
    ),
  ]);

  if (counts.notes === 0) {
    return (
      <EmptyState>
        <Title>{t("title")}</Title>
        <Text>{t("empty")}</Text>
      </EmptyState>
    );
  }

  return (
    <Stack>
      <Title>{t("title")}</Title>
      <Text>{t("counts", counts)}</Text>
      <ButtonLink solid download href="/exportar/descargar">{t("download")}</ButtonLink>
    </Stack>
  );
}
