import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { TrashActions } from "@/components/screens/trash-actions";
import { EmptyState, ListRow, Page, PageHeader, Stack, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { readTrash } from "@/lib/notes/note-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trash");
  return { title: t("title") };
}

// RC-08: Papelera, each note opening read-only, with «Restaurar» and «Eliminar para siempre».
export default async function TrashPage() {
  const [t, format, notes] = await Promise.all([getTranslations("trash"), getFormatter(), readTrash()]);
  const now = new Date();
  return (
    <Page>
      <PageHeader title={t("title")} meta={t("count", { count: notes.length })} />
      {notes.length === 0 ? (
        <EmptyState>
          <Text>{t("empty")}</Text>
        </EmptyState>
      ) : (
        <Stack>
          {notes.map((note) => (
            <ListRow
              key={note.id}
              href={`/papelera/${note.id}`}
              title={note.title}
              meta={t(note.folder ? "deletedIn" : "deleted", { folder: note.folder, when: format.relativeTime(note.deletedAt, { now, unit: agoUnit(note.deletedAt, now) }) })}
              action={<TrashActions id={note.id} title={note.title} />}
            />
          ))}
        </Stack>
      )}
    </Page>
  );
}
