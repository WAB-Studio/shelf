import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { ButtonLink, LogLine, LogList, Page, PageHeader, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { listReveals } from "@/lib/secrets/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reveals");
  return { title: t("title") };
}

// RC-44: who read which secret, and when; the last 50.
export default async function RevealsPage() {
  const [t, format, reveals] = await Promise.all([getTranslations("reveals"), getFormatter(), listReveals(50)]);
  const now = new Date();

  return (
    <Page>
      <PageHeader title={t("title")} meta={t("intro")} actions={<ButtonLink href="/claude">{t("back")}</ButtonLink>} />
      {reveals.length === 0 ? (
        <Text>{t("none")}</Text>
      ) : (
        <LogList>
          {reveals.map((reveal) => {
            const when = format.relativeTime(reveal.revealedAt, { now, unit: agoUnit(reveal.revealedAt, now) });
            return reveal.revoked ? (
              <LogLine key={reveal.id} blocked href={`/notas/${reveal.noteId}`} title={t("blocked", { via: reveal.via ?? "" })} meta={t("blockedMeta", { note: reveal.noteTitle, when })} />
            ) : (
              <LogLine
                key={reveal.id}
                href={`/notas/${reveal.noteId}`}
                title={reveal.label}
                meta={t("meta", { note: reveal.noteTitle, reader: reveal.source === "web" ? t("web") : t("claude", { via: reveal.via ?? "" }), when })}
              />
            );
          })}
        </LogList>
      )}
    </Page>
  );
}
