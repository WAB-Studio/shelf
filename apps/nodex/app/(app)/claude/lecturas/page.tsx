import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { ButtonLink, NoteRow, Stack, Text, Title } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { listReveals } from "@/lib/secrets/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reveals");
  return { title: t("title") };
}

// RC-43: who read which secret, and when; the last 50.
export default async function RevealsPage() {
  const [t, format, reveals] = await Promise.all([getTranslations("reveals"), getFormatter(), listReveals(50)]);
  const now = new Date();

  return (
    <Stack>
      <Title>{t("title")}</Title>
      <Text>{t("intro")}</Text>
      {reveals.length === 0 ? <Text>{t("none")}</Text> : null}
      {reveals.map((reveal) => (
        <NoteRow
          key={reveal.id}
          href={`/notas/${reveal.noteId}`}
          title={reveal.label}
          meta={t("meta", {
            note: reveal.noteTitle,
            reader: reveal.source === "web" ? t("web") : t(reveal.revoked ? "revoked" : "claude", { via: reveal.via ?? "" }),
            when: format.relativeTime(reveal.revealedAt, { now, unit: agoUnit(reveal.revealedAt, now) }),
          })}
          tags={[]}
        />
      ))}
      <ButtonLink href="/claude">{t("back")}</ButtonLink>
    </Stack>
  );
}
