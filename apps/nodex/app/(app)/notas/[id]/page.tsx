import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { MarkdownBody, type KnownEntries } from "@/components/screens/markdown-body";
import { NoteEditor } from "@/components/screens/note-editor";
import { NoteList } from "@/components/screens/note-list";
import { TopicHints } from "@/components/screens/topic-hints";
import { SecretsPanel } from "@/components/screens/secrets-panel";
import { NoteMenu } from "@/components/screens/note-menu";
import { BacklinkRow, ButtonLink, EmptyState, FolderChip, LocalMap, MarginSection, NoteFrame, NoteTitle, Notice, Row, Text } from "@/components/ui";
import { buildGraph } from "@/lib/map/graph";
import { readMap } from "@/lib/map/queries";
import { agoUnit } from "@/lib/notes/ago";
import { readHints } from "@/lib/notes/hint-queries";
import { readNote } from "@/lib/notes/note-queries";
import { readIndex } from "@/lib/notes/queries";
import { idSchema } from "@/lib/notes/schema";
import { pendingHref } from "@/lib/notes/wikilinks";
import { listSecretLabels } from "@/lib/secrets/queries";
import { readVault } from "@/lib/vault/queries";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav"))("notes") };
}

// RC-29: the rendered note, its list column and its margin. The reads fan out at once (RNC-04).
export default async function NotePage({ params, searchParams }: Props) {
  // Next hands the segment already decoded.
  const { id } = await params;
  const known = idSchema.safeParse(id).success;
  const [t, tMap, tNotes, tSecrets, format, note, index, { rows }, query, secrets, vault, hints] = await Promise.all([
    getTranslations("note"),
    getTranslations("map"),
    getTranslations("notes"),
    getTranslations("secrets"),
    getFormatter(),
    known ? readNote(id) : Promise.resolve(null),
    readIndex({ folder: "", tag: "" }),
    readMap(),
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

  const graph = buildGraph(rows);
  const me = graph.nodes.find((node) => node.id === note.id);
  const around = new Set([note.id, ...(me?.neighbours ?? [])]);
  const connections = Object.fromEntries(graph.nodes.map((node) => [node.id, node.degree]));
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
      list={<NoteList notes={index} connections={connections} current={note} relatedIds={me?.neighbours ?? []} />}
      margin={
        <>
          <MarginSection title={t("localMap")}>
            <LocalMap
              label={t("localMapLabel")}
              nodes={graph.nodes.filter((node) => around.has(node.id))}
              edges={graph.edges.filter((edge) => around.has(edge.from) && around.has(edge.to))}
              selectedId={note.id}
              rootName={tMap("root")}
            />
            <ButtonLink href="/">{t("openInMap")}</ButtonLink>
          </MarginSection>
          <MarginSection title={t("backlinks", { count: note.backlinks.length })}>
            {note.backlinks.length === 0 ? <Text>{t("noBacklinks")}</Text> : null}
            {note.backlinks.map((link) => (
              <BacklinkRow key={link.id} href={`/notas/${link.id}`} title={link.title} line={link.line} />
            ))}
          </MarginSection>
          <MarginSection title={tSecrets("title")}>
            <SecretsPanel noteId={note.id} secrets={secrets.map(({ label, onlyMe }) => ({ label, onlyMe }))} vault={vault} />
          </MarginSection>
        </>
      }
    >
      <NoteEditor
        key={note.version}
        note={editable}
        known={entries}
        startEditing={query.editar === "1"}
        chip={<FolderChip folder={note.folder}>{note.folder || tNotes("noFolder")}</FolderChip>}
        menu={<NoteMenu note={editable} />}
        intro={
          <>
            {replacedBy ? <Notice text={t("replacedBy")} links={replacedBy.map(ref)} /> : null}
            {longer ? <Notice text={t("current")} links={current.map(ref)} /> : null}
            <TopicHints noteId={note.id} hints={hints} />
            <NoteTitle>{note.title}</NoteTitle>
            <Text>{t("saved", { when: format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) }), from })}</Text>
            {note.tags.length > 0 ? <Text>{note.tags.map((tag) => `#${tag}`).join(" ")}</Text> : null}
          </>
        }
      >
        <MarkdownBody body={note.body} known={entries} />
      </NoteEditor>
    </NoteFrame>
  );
}
