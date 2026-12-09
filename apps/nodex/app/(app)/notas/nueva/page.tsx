import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { NewNoteForm } from "@/components/screens/new-note-form";
import { Page, PageHeader } from "@/components/ui";
import { parseNoteFilter } from "@/lib/notes/params";
import { readFacets } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("newNote");
  return { title: t("title") };
}

// RC-31: the title from a pending link (`?titulo=`) and the open folder (`?folder=`) fill the form.
export default async function NewNotePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const [t, facets] = await Promise.all([getTranslations("newNote"), readFacets()]);
  const { folder } = parseNoteFilter(params);
  const title = Array.isArray(params.titulo) ? params.titulo[0] : params.titulo;
  return (
    <Page>
      <PageHeader title={t("title")} />
      <NewNoteForm title={(title ?? "").slice(0, 120)} folder={folder} folders={facets.folders} />
    </Page>
  );
}
