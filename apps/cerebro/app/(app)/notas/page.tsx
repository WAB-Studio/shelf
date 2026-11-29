import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Button, ButtonLink, Chip, Chips, EmptyState, Field, Form, folderColour, NoteGroup, NoteRow, Row, Stack, Text, Title } from "@/components/ui";
import { ago } from "@/lib/notes/ago";
import { parseNoteFilter, type NoteFilter } from "@/lib/notes/params";
import { readFacets, readIndex, searchNotes, type IndexEntry } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("notes") };
}

// The page's own address with one filter changed; the search words travel with it.
function href(filter: NoteFilter, change: Partial<NoteFilter>): string {
  const next = { ...filter, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
  const query = params.toString();
  return query ? `/notas?${query}` : "/notas";
}

// RC-28: search, the filters, then the notes by folder, newest first inside each.
export default async function NotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseNoteFilter(await searchParams);
  const [nav, t, facets, notes] = await Promise.all([
    getTranslations("nav"),
    getTranslations("notes"),
    readFacets(),
    filter.q ? searchNotes(filter) : readIndex(filter),
  ]);

  const searching = filter.q !== "";
  const meta = (note: IndexEntry) => ago(note.savedAt);
  const snippetOf = (note: IndexEntry) => ("snippet" in note ? String(note.snippet) : undefined);
  const row = (note: IndexEntry, withFolder: boolean) => (
    <NoteRow
      key={note.id}
      href={`/notas/${note.id}`}
      title={note.title}
      meta={withFolder && note.folder ? `${note.folder} · ${meta(note)}` : meta(note)}
      tags={note.tags}
      snippet={snippetOf(note)}
    />
  );

  const folders = [...new Set(notes.map((note) => note.folder))].sort((a, b) => a.localeCompare(b));

  let list;
  if (notes.length === 0) {
    list = (
      <EmptyState>
        <Text>{searching ? t("noMatch", { query: filter.q }) : filter.folder || filter.tag ? t("noneHere") : t("noneYet")}</Text>
        <ButtonLink solid href="/notas/nueva">{t("newNote")}</ButtonLink>
      </EmptyState>
    );
  } else if (searching) {
    list = <Stack>{notes.map((note) => row(note, true))}</Stack>;
  } else {
    list = (
      <Stack>
        {folders.map((folder) => (
          <NoteGroup key={folder} label={folder || t("noFolder")} colour={folderColour(folder)}>
            {notes.filter((note) => note.folder === folder).map((note) => row(note, false))}
          </NoteGroup>
        ))}
      </Stack>
    );
  }

  return (
    <Stack>
      <Row>
        <Title>{nav("notes")}</Title>
        <ButtonLink solid href="/notas/nueva">{t("newNote")}</ButtonLink>
      </Row>
      <Form action="/notas" method="get">
        <Field type="search" name="q" label={t("search")} defaultValue={filter.q} />
        {filter.folder ? <input type="hidden" name="folder" value={filter.folder} /> : null}
        {filter.tag ? <input type="hidden" name="tag" value={filter.tag} /> : null}
        <Button type="submit">{t("searchButton")}</Button>
      </Form>
      {facets.folders.length > 0 ? (
        <Chips label={t("folders")}>
          <Chip href={href(filter, { folder: "" })} active={filter.folder === ""}>{t("allFolders")}</Chip>
          {facets.folders.map((folder) => (
            <Chip key={folder} href={href(filter, { folder })} active={filter.folder === folder} colour={folderColour(folder)}>{folder}</Chip>
          ))}
        </Chips>
      ) : null}
      {facets.tags.length > 0 ? (
        <Chips label={t("tags")}>
          {facets.tags.map((tag) => (
            <Chip key={tag} href={href(filter, { tag: filter.tag === tag ? "" : tag })} active={filter.tag === tag}>{`#${tag}`}</Chip>
          ))}
        </Chips>
      ) : null}
      {list}
    </Stack>
  );
}
