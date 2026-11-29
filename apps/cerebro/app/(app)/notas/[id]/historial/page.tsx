import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody } from "@/components/screens/markdown-body";
import { RestoreVersion } from "@/components/screens/restore-version";
import { ButtonLink, Compare, NoteRow, Row, Stack, Text, Title } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { readHistory } from "@/lib/notes/note-queries";
import { readIndex } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("note");
  return { title: t("history") };
}

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string | string[] }> };

// RC-07: the versions of a note, the chosen one rendered beside them, «Restaurar esta».
export default async function HistoryPage({ params, searchParams }: Props) {
  const [{ id }, { v }] = await Promise.all([params, searchParams]);
  const asked = Number(Array.isArray(v) ? v[0] : v);
  const chosen = Number.isInteger(asked) && asked >= 1 ? asked : null;
  const [t, tNote, format, history, index] = await Promise.all([
    getTranslations("history"),
    getTranslations("note"),
    getFormatter(),
    readHistory(id, chosen),
    readIndex({ folder: "", tag: "" }),
  ]);
  if (!history) notFound();

  const now = new Date();
  return (
    <Stack>
      <Title>{t("title", { title: history.title })}</Title>
      <Row>
        <ButtonLink href={`/notas/${id}`}>{t("back")}</ButtonLink>
      </Row>
      <Compare>
        <Stack>
          {history.versions.map((entry) => (
            <NoteRow
              key={entry.version}
              href={`/notas/${id}/historial?v=${entry.version}`}
              title={entry.version === history.current ? `${t("chosen", { version: entry.version })} · ${t("current")}` : t("chosen", { version: entry.version })}
              meta={t("entry", {
                when: format.relativeTime(entry.savedAt, { now, unit: agoUnit(entry.savedAt, now) }),
                from: tNote(entry.savedFrom === "claude" ? "fromClaude" : "fromWeb"),
                size: entry.size,
              })}
              tags={[]}
              current={entry.version === history.chosen?.version}
            />
          ))}
        </Stack>
        {history.chosen ? (
          <Stack>
            <Text>{t("chosen", { version: history.chosen.version })}</Text>
            <MarkdownBody body={history.chosen.body} known={index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }])} />
            {history.chosen.version === history.current ? null : (
              <Row>
                <RestoreVersion id={id} version={history.chosen.version} />
              </Row>
            )}
          </Stack>
        ) : (
          <Text>{t("pick")}</Text>
        )}
      </Compare>
    </Stack>
  );
}
