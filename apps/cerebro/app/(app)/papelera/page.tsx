import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { TrashActions } from "@/components/screens/trash-actions";
import { EmptyState, NoteRow, Stack, Text, Title } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { readTrash } from "@/lib/notes/note-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trash");
  return { title: t("title") };
}

// RC-08: Papelera, each note with «Restaurar» and «Eliminar para siempre».
export default async function TrashPage() {
  const [t, format, notes] = await Promise.all([getTranslations("trash"), getFormatter(), readTrash()]);
  const now = new Date();
  return (
    <Stack>
      <Title>{t("title")}</Title>
      {notes.length === 0 ? (
        <EmptyState>
          <Text>{t("empty")}</Text>
        </EmptyState>
      ) : (
        notes.map((note) => (
          <Stack key={note.id}>
            <NoteRow
              title={note.title}
              meta={t(note.folder ? "deletedIn" : "deleted", { folder: note.folder, when: format.relativeTime(note.deletedAt, { now, unit: agoUnit(note.deletedAt, now) }) })}
              tags={[]}
            />
            <TrashActions id={note.id} title={note.title} />
          </Stack>
        ))
      )}
    </Stack>
  );
}
