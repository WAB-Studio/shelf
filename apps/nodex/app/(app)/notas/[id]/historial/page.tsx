import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody } from "@/components/screens/markdown-body";
import { RestoreVersion } from "@/components/screens/restore-version";
import { ButtonLink, Compare, Details, DiffView, NoteRow, Page, PageHeader, Row, Stack, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { diffCounts, diffLines } from "@/lib/notes/diff";
import { readHistory, readNote } from "@/lib/notes/note-queries";
import { readIndex } from "@/lib/notes/queries";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [t, note] = await Promise.all([getTranslations("history"), readNote(id, { backlinks: false, body: false })]);
  return { title: note ? t("tab", { title: note.title }) : t("title", { title: "" }) };
}

// RC-07, RC-63: the versions of a note by when and from where, the chosen one against the one before it, «Restaurar esta».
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
  const diff = history.chosen ? diffLines(history.chosen.previous ?? "", history.chosen.body) : [];
  const counts = diffCounts(diff);
  return (
    <Page>
      <PageHeader title={t("title", { title: history.title })} actions={<ButtonLink href={`/notas/${id}`}>{t("back")}</ButtonLink>} />
      <Compare>
        <Stack>
          {history.versions.map((entry) => (
            <NoteRow
              key={entry.version}
              href={`/notas/${id}/historial?v=${entry.version}`}
              title={t("entryTitle", {
                when: format.relativeTime(entry.savedAt, { now, unit: agoUnit(entry.savedAt, now) }),
                from: tNote(entry.savedFrom === "claude" ? "fromClaude" : "fromWeb"),
              })}
              meta={t(entry.version === history.current ? "entryMetaCurrent" : "entryMeta", { version: entry.version, size: entry.size })}
              tags={[]}
              current={entry.version === history.chosen?.version}
            />
          ))}
        </Stack>
        {history.chosen ? (
          <Stack>
            <Text>{t("version", { version: history.chosen.version })}</Text>
            <Text>{history.chosen.previous === null && history.chosen.version === 1 ? t("first") : t("counts", counts)}</Text>
            {diff.length > 0 ? <DiffView label={t("diffLabel")} lines={diff} /> : <Text>{t("noChange")}</Text>}
            <Details summary={t("full")}>
              <MarkdownBody body={history.chosen.body} known={index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }])} />
            </Details>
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
    </Page>
  );
}
