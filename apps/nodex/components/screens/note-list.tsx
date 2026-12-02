import { getFormatter, getTranslations } from "next-intl/server";

import { folderColour, NoteGroup, NoteRow, Stack } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import type { IndexEntry } from "@/lib/notes/queries";

// The list column beside a note (DESIGN «Nota»): the notes by folder, each with its connections and when it was saved.
export async function NoteList({ notes, connections, currentId }: { notes: IndexEntry[]; connections: Record<string, number>; currentId: string }) {
  const [t, format] = await Promise.all([getTranslations("notes"), getFormatter()]);
  const now = new Date();
  const folders = [...new Set(notes.map((note) => note.folder))].sort((a, b) => a.localeCompare(b));
  return (
    <Stack>
      {folders.map((folder) => (
        <NoteGroup key={folder} label={folder || t("noFolder")} colour={folderColour(folder)}>
          {notes
            .filter((note) => note.folder === folder)
            .map((note) => (
              <NoteRow
                key={note.id}
                href={`/notas/${note.id}`}
                title={note.title}
                meta={t("listMeta", { connections: t("connections", { count: connections[note.id] ?? 0 }), when: format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) }) })}
                tags={[]}
                current={note.id === currentId}
              />
            ))}
        </NoteGroup>
      ))}
    </Stack>
  );
}
