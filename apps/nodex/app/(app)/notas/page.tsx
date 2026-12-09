import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { TrashedNotice } from "@/components/screens/trashed-notice";
import { ButtonLink, Chip, Chips, Details, EmptyState, folderColour, NoteGroup, NoteRow, Page, PageHeader, SearchBar, Stack, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { excerpt } from "@/lib/notes/excerpt";
import { splitTags } from "@/lib/notes/facets";
import { readTrashedTitle } from "@/lib/notes/note-queries";
import { parseNoteFilter, type NoteFilter } from "@/lib/notes/params";
import { readFacets, readIndex, searchNotes, type IndexEntry } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("notes") };
}

// Without a folder chosen each folder shows its latest few, so the page is an overview and not every note at once.
const PREVIEW = 6;
const DIARY = "Diario";
const DIARY_PREVIEW = 3;

// The page's own address with one filter changed; the search words travel with it.
function href(filter: NoteFilter, change: Partial<NoteFilter>): string {
  const next = { ...filter, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
  const query = params.toString();
  return query ? `/notas?${query}` : "/notas";
}

// RC-66: search, the filters, then the notes by folder, newest first inside each.
export default async function NotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filter = parseNoteFilter(params);
  const moved = Array.isArray(params.movida) ? params.movida[0] : params.movida;
  const [nav, t, tExport, format, facets, notes, trashedTitle] = await Promise.all([
    getTranslations("nav"),
    getTranslations("notes"),
    getTranslations("export"),
    getFormatter(),
    readFacets(),
    filter.q ? searchNotes(filter) : readIndex(filter),
    moved ? readTrashedTitle(moved) : Promise.resolve(null),
  ]);

  const searching = filter.q !== "";
  const tags = splitTags(facets.tags, filter.tag);
  const now = new Date();
  const saved = (note: IndexEntry) => format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) });
  const row = (note: IndexEntry & { snippet?: string }, withFolder: boolean) => (
    <NoteRow
      key={note.id}
      href={`/notas/${note.id}`}
      title={note.title}
      meta={withFolder && note.folder ? `${note.folder} · ${saved(note)}` : saved(note)}
      tags={note.tags}
      snippet={note.snippet ?? excerpt(note.lead)}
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
        {folders.map((folder) => {
          const inFolder = notes.filter((note) => note.folder === folder);
          const shown = filter.folder ? inFolder : inFolder.slice(0, folder === DIARY ? DIARY_PREVIEW : PREVIEW);
          return (
            <Stack key={folder}>
              <NoteGroup grid label={folder || t("noFolder")} colour={folderColour(folder)} count={inFolder.length} href={filter.folder || folder === "" ? undefined : href(filter, { folder })}>
                {shown.map((note) => row(note, false))}
              </NoteGroup>
              {shown.length < inFolder.length ? (
                <ButtonLink href={href(filter, { folder })}>{t("seeAll", { count: inFolder.length, folder: folder || t("noFolder") })}</ButtonLink>
              ) : null}
            </Stack>
          );
        })}
      </Stack>
    );
  }

  return (
    <Page>
      <PageHeader
        title={nav("notes")}
        meta={t("count", { count: notes.length })}
        actions={
          <>
            <ButtonLink download href="/exportar/descargar">{tExport("download")}</ButtonLink>
            <ButtonLink href="/papelera">{t("trash")}</ButtonLink>
            <ButtonLink solid href="/notas/nueva">{t("newNote")}</ButtonLink>
          </>
        }
      />
      {moved && trashedTitle !== null ? <TrashedNotice id={moved} title={trashedTitle} /> : null}
      <SearchBar action="/notas" label={t("search")} defaultValue={filter.q} keep={{ folder: filter.folder, tag: filter.tag }} />
      {filter.folder || filter.tag || tags.shown.length > 0 ? (
        <Chips label={t("filters")}>
          {filter.folder ? <Chip href={href(filter, { folder: "" })} active colour={folderColour(filter.folder)}>{t("clearFolder", { folder: filter.folder })}</Chip> : null}
          {tags.shown.map(({ tag }) => (
            <Chip key={tag} href={href(filter, { tag: filter.tag === tag ? "" : tag })} active={filter.tag === tag}>{`#${tag}`}</Chip>
          ))}
        </Chips>
      ) : null}
      {tags.more.length > 0 ? (
        <Details summary={t("moreTags")}>
          <Chips label={t("tags")}>
            {tags.more.map(({ tag }) => (
              <Chip key={tag} href={href(filter, { tag })}>{`#${tag}`}</Chip>
            ))}
          </Chips>
        </Details>
      ) : null}
      {list}
    </Page>
  );
}
