import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ButtonLink, EmptyState, Row, Text } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("map");
  return { title: t("title") };
}

// Mapa is the screen Cerebro opens on (RC-32). The drawing comes with the notes; until then, the empty state.
export default async function MapPage() {
  const t = await getTranslations("map");
  return (
    <EmptyState title={t("emptyTitle")}>
      <Text>{t("empty")}</Text>
      <Row>
        <ButtonLink solid href="/notas">{t("createNote")}</ButtonLink>
        <ButtonLink href="/claude">{t("connectClaude")}</ButtonLink>
      </Row>
    </EmptyState>
  );
}
