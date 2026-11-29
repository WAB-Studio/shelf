import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { MapView } from "@/components/screens/map-view";
import { ButtonLink, EmptyState, Row, Text } from "@/components/ui";
import { buildGraph } from "@/lib/map/graph";
import { readMap } from "@/lib/map/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("map");
  return { title: t("title") };
}

// Mapa is the screen Cerebro opens on (RC-32); with no notes, the empty state.
export default async function MapPage() {
  const [t, { rows, positions }] = await Promise.all([getTranslations("map"), readMap()]);
  if (rows.length === 0) {
    return (
      <EmptyState>
        <Text>{t("empty")}</Text>
        <Row>
          <ButtonLink solid href="/notas">{t("createNote")}</ButtonLink>
          <ButtonLink href="/claude">{t("connectClaude")}</ButtonLink>
        </Row>
      </EmptyState>
    );
  }
  return <MapView graph={buildGraph(rows)} saved={positions} />;
}
