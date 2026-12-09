import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody } from "@/components/screens/markdown-body";
import { RestoreVersion } from "@/components/screens/restore-version";
import { Bar, ButtonLink, Compare, Details, DiffView, NoteFolderChip, NoteRow, NoteTitle, Page, Stack, SubTitle, Text } from "@/components/ui";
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
  const [t, tNote, tNotes, format, history, index] = await Promise.all([
    getTranslations("history"),
    getTranslations("note"),
    getTranslations("notes"),
    getFormatter(),
    readHistory(id, chosen),
    readIndex({ folder: "", tag: "" }),
  ]);
  if (!history) notFound();
  // No version asked for: the one the note is at now.
  if (chosen === null) redirect(`/notas/${id}/historial?v=${history.current}`);

  const now = new Date();
  const diff = history.chosen ? diffLines(history.chosen.previous ?? "", history.chosen.body) : [];
  const counts = diffCounts(diff);
  // The day and the minute, in Bogotá; the year only when it is not this one.
  const stamp = (at: Date) =>
    format.dateTime(at, { day: "numeric", month: "short", ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }), hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Bogota" });
  const heading = (entry: { savedAt: Date; savedFrom: "web" | "claude" }) => t("entryTitle", { when: stamp(entry.savedAt), from: tNote(entry.savedFrom === "claude" ? "fromClaude" : "fromWeb") });
  const folder = history.versions[0]?.folder ?? "";
  const shown = history.versions.find((entry) => entry.version === history.chosen?.version);
  return (
    <Page>
      <Bar start={<NoteFolderChip folder={folder}>{folder || tNotes("noFolder")}</NoteFolderChip>}>
        <ButtonLink href={`/notas/${id}`}>{t("back")}</ButtonLink>
      </Bar>
      <NoteTitle>{history.title}</NoteTitle>
      <Text>{t("subtitle")}</Text>
      <Compare list>
        <Stack>
          {history.versions.map((entry) => (
            <NoteRow
              key={entry.version}
              href={`/notas/${id}/historial?v=${entry.version}`}
              title={heading(entry)}
              meta={t(entry.version === history.current ? "entryMetaCurrent" : "entryMeta", {
                version: entry.version,
                when: format.relativeTime(entry.savedAt, { now, unit: agoUnit(entry.savedAt, now) }),
              })}
              tags={[]}
              current={entry.version === history.chosen?.version}
            />
          ))}
        </Stack>
        {history.chosen && shown ? (
          <Stack>
            <Bar start={<SubTitle>{heading(shown)}</SubTitle>}>
              {history.chosen.version === history.current ? null : <RestoreVersion id={id} version={history.chosen.version} />}
            </Bar>
            <Text>{history.chosen.previous === null && history.chosen.version === 1 ? t("first") : t("counts", counts)}</Text>
            {diff.length > 0 ? <DiffView label={t("diffLabel")} lines={diff} /> : <Text>{t("noChange")}</Text>}
            <Details summary={t("full")}>
              <MarkdownBody body={history.chosen.body} known={index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }])} />
            </Details>
          </Stack>
        ) : (
          <Text>{t("pick")}</Text>
        )}
      </Compare>
    </Page>
  );
}
