import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody, type KnownEntries } from "@/components/screens/markdown-body";
import { NoteEditor } from "@/components/screens/note-editor";
import { TopicHints } from "@/components/screens/topic-hints";
import { SecretsPanel } from "@/components/screens/secrets-panel";
import { NoteMenu } from "@/components/screens/note-menu";
import { ButtonLink, EmptyState, MarginSection, NeighbourRow, NoteFolderChip, NoteFrame, NoteTitle, Notice, Row, Text, TextLink } from "@/components/ui";
import { agoUnit, isJustNow } from "@/lib/notes/ago";
import { isDiaryFolder } from "@/lib/notes/diary";
import { readHints } from "@/lib/notes/hint-queries";
import { neighboursOf } from "@/lib/notes/neighbours";
import { readNote } from "@/lib/notes/note-queries";
import { readFacets, readIndex } from "@/lib/notes/queries";
import { idSchema } from "@/lib/notes/schema";
import { pendingHref } from "@/lib/notes/wikilinks";
import { listSecretLabels } from "@/lib/secrets/queries";
import { readVault } from "@/lib/vault/queries";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

// The tab names the note; the lightest read, with neither its body nor its backlinks.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [nav, note] = await Promise.all([getTranslations("nav"), readNote(id, { backlinks: false, body: false })]);
  return { title: note?.title ?? nav("notes") };
}

// RC-59: the rendered note and its margin. The reads fan out at once (RNC-04).
export default async function NotePage({ params, searchParams }: Props) {
  // Next hands the segment already decoded.
  const { id } = await params;
  const known = idSchema.safeParse(id).success;
  const [t, tNotes, tSecrets, format, note, index, facets, query, secrets, vault, hints] = await Promise.all([
    getTranslations("note"),
    getTranslations("notes"),
    getTranslations("secrets"),
    getFormatter(),
    known ? readNote(id) : Promise.resolve(null),
    readIndex({ folder: "", tag: "" }),
    readFacets(),
    searchParams,
    known ? listSecretLabels(id) : Promise.resolve([]),
    readVault(),
    known ? readHints(id) : Promise.resolve([]),
  ]);

  if (!note) {
    // An address that names a title: its note when there is one, otherwise the page that names it and offers to create it.
    if (known) notFound();
    const byTitle = index.find((entry) => entry.title.toLowerCase() === id.toLowerCase());
    if (byTitle) redirect(`/notas/${byTitle.id}`);
    return (
      <EmptyState>
        <Text>{t("missingTitle", { title: id })}</Text>
        <Text>{t("missingText")}</Text>
        <Row>
          <ButtonLink pending href={pendingHref(id)}>{t("create", { title: id })}</ButtonLink>
          <ButtonLink href="/notas">{t("toNotes")}</ButtonLink>
        </Row>
      </EmptyState>
    );
  }

  // RC-84: a day of the diary reads in Hoy. «Editar» there still opens the note itself, in edit.
  if (isDiaryFolder(note.folder) && /^\d{4}-\d{2}-\d{2}$/.test(note.title) && query.editar !== "1") redirect(`/hoy?dia=${note.title}`);

  const neighbours = neighboursOf(note, index);
  const entries: KnownEntries = index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }]);
  const now = new Date();
  const from = t(note.savedFrom === "claude" ? "fromClaude" : "fromWeb");
  const { id: noteId, title, folder, body, version } = note;
  const { replacedBy, current } = note.vigencia;
  const ref = (entry: { id: string; title: string }) => ({ href: `/notas/${entry.id}`, label: entry.title });
  // «Vigente» only when the chain runs past the note that replaced this one.
  const longer = replacedBy && current && (current.length !== replacedBy.length || current.some((head) => !replacedBy.some((direct) => direct.id === head.id)));
  const editable = { id: noteId, title, folder, body, version };

  return (
    <NoteFrame
      margin={
        <>
          {neighbours.length > 0 ? (
            <MarginSection title={t("neighbours")}>
              {neighbours.map((link) => (
                <NeighbourRow key={link.id} href={`/notas/${link.id}`} title={link.title} direction={link.direction} directionLabel={t(`direction.${link.direction}`)} line={link.line} />
              ))}
            </MarginSection>
          ) : null}
          <MarginSection title={tSecrets("title")}>
            <SecretsPanel noteId={note.id} secrets={secrets.map(({ label, onlyMe }) => ({ label, onlyMe }))} vault={vault} />
          </MarginSection>
        </>
      }
    >
      <NoteEditor
        key={`${note.version}:${note.savedAt.getTime()}`}
        note={editable}
        known={entries}
        startEditing={query.editar === "1"}
        chip={<NoteFolderChip folder={note.folder}>{note.folder || tNotes("noFolder")}</NoteFolderChip>}
        menu={<NoteMenu note={editable} folders={facets.folders} />}
        intro={
          <>
            {replacedBy ? <Notice text={t("replacedBy")} links={replacedBy.map(ref)} /> : null}
            {longer ? <Notice text={t("current")} links={current.map(ref)} /> : null}
            <TopicHints noteId={note.id} hints={hints} />
            <NoteTitle>{note.title}</NoteTitle>
            <Text>
              {t.rich(isJustNow(note.savedAt, now) ? "savedNow" : "saved", {
                when: format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) }),
                from,
                history: (chunks) => <TextLink href={`/notas/${noteId}/historial?v=${version}`}>{chunks}</TextLink>,
              })}
            </Text>
          </>
        }
      >
        <MarkdownBody body={note.body} known={entries} ticking={{ id: noteId, version }} />
      </NoteEditor>
    </NoteFrame>
  );
}
