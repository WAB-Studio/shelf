import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody } from "@/components/screens/markdown-body";
import { TrashActions } from "@/components/screens/trash-actions";
import { ButtonLink, FolderChip, Page, PageHeader, Row, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { readTrashedNote } from "@/lib/notes/note-queries";
import { readIndex } from "@/lib/notes/queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ id }, t] = await Promise.all([params, getTranslations("trash")]);
  const note = await readTrashedNote(id);
  return { title: note ? `${note.title} · ${t("title")}` : t("title") };
}

// RC-08: a note in Papelera, read as it was and never editable; to change it, restore it first.
export default async function TrashedNotePage({ params }: Props) {
  const { id } = await params;
  const [t, tNotes, format, note, index] = await Promise.all([getTranslations("trash"), getTranslations("notes"), getFormatter(), readTrashedNote(id), readIndex({ folder: "", tag: "" })]);
  if (!note) notFound();

  const now = new Date();
  return (
    <Page>
      <PageHeader
        title={note.title}
        meta={t("deletedAt", { when: format.relativeTime(note.deletedAt, { now, unit: agoUnit(note.deletedAt, now) }) })}
        actions={<ButtonLink href="/papelera">{t("back")}</ButtonLink>}
      />
      <Row>
        <FolderChip folder={note.folder}>{note.folder || tNotes("noFolder")}</FolderChip>
        <Text>{t("readOnly")}</Text>
      </Row>
      <TrashActions id={note.id} title={note.title} leaves />
      <MarkdownBody body={note.body} known={index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }])} />
    </Page>
  );
}
