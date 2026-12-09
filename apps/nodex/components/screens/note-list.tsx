import { getFormatter, getTranslations } from "next-intl/server";

import { ButtonLink, folderColour, MarginSection, NoteGroup, NoteRow, Stack, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import type { IndexEntry } from "@/lib/notes/queries";

const SIBLINGS = 8;

type Props = { notes: IndexEntry[]; connections: Record<string, number>; current: { id: string; folder: string }; relatedIds: string[] };

// The list column beside a note (DESIGN «Nota»): the notes it links to or is linked from, by folder, then the latest
// others of its own folder. Never the whole index: a column of every note scrolled for pages.
export async function NoteList({ notes, connections, current, relatedIds }: Props) {
  const [t, format] = await Promise.all([getTranslations("notes"), getFormatter()]);
  const now = new Date();
  const related = new Set(relatedIds);
  const byConnections = (a: IndexEntry, b: IndexEntry) => (connections[b.id] ?? 0) - (connections[a.id] ?? 0) || a.title.localeCompare(b.title);
  const linked = notes.filter((note) => related.has(note.id)).sort(byConnections);
  const folders = [...new Set(linked.map((note) => note.folder))].sort((a, b) => a.localeCompare(b));
  const siblings = notes
    .filter((note) => note.folder === current.folder && !related.has(note.id))
    .sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime())
    .slice(0, SIBLINGS);

  const row = (note: IndexEntry) => (
    <NoteRow
      key={note.id}
      href={`/notas/${note.id}`}
      title={note.title}
      meta={t("listMeta", { connections: t("connections", { count: connections[note.id] ?? 0 }), when: format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) }) })}
      tags={[]}
      current={note.id === current.id}
    />
  );

  return (
    <Stack>
      <MarginSection title={t("related", { count: linked.length })}>
        {linked.length === 0 ? <Text>{t("noRelated")}</Text> : null}
      </MarginSection>
      {folders.map((folder) => (
        <NoteGroup key={folder} label={folder || t("noFolder")} colour={folderColour(folder)}>
          {linked.filter((note) => note.folder === folder).map(row)}
        </NoteGroup>
      ))}
      <NoteGroup label={t("sameFolder", { folder: current.folder || t("noFolder") })} colour={folderColour(current.folder)}>
        {siblings.map(row)}
      </NoteGroup>
      <ButtonLink href="/notas">{t("allNotes")}</ButtonLink>
    </Stack>
  );
}
