import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { TrashedNotice } from "@/components/screens/trashed-notice";
import { ButtonLink, Chip, Chips, Details, EmptyState, folderColour, NoteGroup, NoteRow, Page, PageHeader, Row, SearchBar, Stack, Text } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { isDiaryFolder } from "@/lib/notes/diary";
import { excerpt } from "@/lib/notes/excerpt";
import { childrenOf, groupOf, isUnder, relativeTo } from "@/lib/notes/groups";
import { splitTags } from "@/lib/notes/facets";
import { readTrashedTitle } from "@/lib/notes/note-queries";
import { parseNoteFilter, type NoteFilter } from "@/lib/notes/params";
import { readFacets, readIndex, searchNotes, type IndexEntry, type SearchHit } from "@/lib/notes/queries";
import { snippetParts } from "@/lib/notes/snippet";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("notes") };
}

// Without a folder chosen each folder shows its latest few, so the page is an overview and not every note at once.
const PREVIEW = 6;

// The page's own address with one filter changed; the search words travel with it.
function href(filter: NoteFilter, change: Partial<NoteFilter>): string {
  const next = { ...filter, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
  const query = params.toString();
  return query ? `/notas?${query}` : "/notas";
}

// «Nueva nota» from here: with the words searched for as its title, or in the folder being looked at.
function newNoteHref(filter: NoteFilter): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("titulo", filter.q);
  else if (filter.folder) params.set("folder", filter.folder);
  const query = params.toString();
  return query ? `/notas/nueva?${query}` : "/notas/nueva";
}

// RC-95: search, the filters, then the notes grouped by folder level, newest first inside each; the diary is one door to «Hoy».
export default async function NotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filter = parseNoteFilter(params);
  if (filter.q === "" && isDiaryFolder(filter.folder)) redirect("/hoy");
  const moved = Array.isArray(params.movida) ? params.movida[0] : params.movida;
  const [nav, t, format, facets, notes, trashedTitle] = await Promise.all([
    getTranslations("nav"),
    getTranslations("notes"),
    getFormatter(),
    readFacets(),
    filter.q ? searchNotes(filter) : readIndex(filter),
    moved ? readTrashedTitle(moved) : Promise.resolve(null),
  ]);

  const searching = filter.q !== "";
  const tags = splitTags(facets.tags, filter.tag);
  const now = new Date();
  const saved = (note: IndexEntry) => format.relativeTime(note.savedAt, { now, unit: agoUnit(note.savedAt, now) });
  // `group` names the note's folder from inside the group it is shown in; none names its full folder (search).
  const row = (note: IndexEntry | SearchHit, group?: string) => {
    const place = group === undefined ? note.folder : note.folder === group ? "" : relativeTo(note.folder, group);
    return (
    <NoteRow
      key={note.id}
      href={`/notas/${note.id}`}
      title={note.title}
      meta={place ? `${place} · ${saved(note)}` : saved(note)}
      snippet={"snippet" in note ? snippetParts(note.snippet, note.snippetMarked, note.snippetAt, note.size) : [{ text: excerpt(note.lead) }]}
    />
    );
  };

  const folders = [...new Set(notes.map((note) => note.folder))];
  const groups = [...new Set(folders.map((folder) => groupOf(folder, filter.folder)))].sort((a, b) => a.localeCompare(b));

  const segments = filter.folder.split("/");
  const folderName = segments.at(-1) ?? "";
  const folderPath = segments.length > 1 ? filter.folder : "";

  let list;
  if (notes.length === 0) {
    list = (
      <EmptyState>
        <Text>{searching ? t("noMatch", { query: filter.q }) : filter.folder || filter.tag ? t("noneHere") : t("noneYet")}</Text>
        <ButtonLink solid href={newNoteHref(filter)}>{t("newNote")}</ButtonLink>
      </EmptyState>
    );
  } else if (searching) {
    list = <Stack>{notes.map((note) => row(note))}</Stack>;
  } else {
    list = (
      <Stack>
        {groups.map((group) => {
          if (isDiaryFolder(group)) {
            return (
              <NoteGroup key={group} label={group} colour={folderColour(group)} href="/hoy">
                <Row>
                  <ButtonLink href="/hoy">{t("diaryOpen")}</ButtonLink>
                </Row>
              </NoteGroup>
            );
          }
          // The chosen folder's own notes, or the root's: they hold no child folder to roll up.
          const own = group === filter.folder;
          const inGroup = notes.filter((note) => (own ? note.folder === group : isUnder(note.folder, group)));
          const open = own && filter.folder !== "";
          const shown = open ? inGroup : inGroup.slice(0, PREVIEW);
          const children = own ? [] : childrenOf(group, folders);
          // The chosen folder's own notes need no label: the page is titled with it.
          const label = open ? (groups.length === 1 ? undefined : t("here")) : relativeTo(group, filter.folder) || t("noFolder");
          return (
            <Stack key={group}>
              <NoteGroup grid label={label} colour={folderColour(group)} href={open || group === "" ? undefined : href(filter, { folder: group })}>
                {shown.map((note) => row(note, group))}
              </NoteGroup>
              {shown.length < inGroup.length || children.length > 0 ? (
                <Row>
                  {shown.length < inGroup.length ? (
                    <ButtonLink href={href(filter, { folder: group })}>{t("seeAll", { folder: relativeTo(group, filter.folder) || t("noFolder") })}</ButtonLink>
                  ) : null}
                  {children.length > 0 ? (
                    <Chips end label={t("subfolders", { folder: relativeTo(group, filter.folder) })}>
                      {children.map((child) => (
                        <Chip key={child} href={href(filter, { folder: child })}>{relativeTo(child, group)}</Chip>
                      ))}
                    </Chips>
                  ) : null}
                </Row>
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
        title={filter.folder ? folderName : nav("notes")}
        meta={filter.folder && folderPath ? `${folderPath} · ${t("count", { count: notes.length })}` : t("count", { count: notes.length })}
        actions={<ButtonLink href="/papelera">{t("trash")}</ButtonLink>}
        primary={<ButtonLink solid href={newNoteHref(filter)}>{t("newNote")}</ButtonLink>}
      />
      {moved && trashedTitle !== null ? <TrashedNotice id={moved} title={trashedTitle} /> : null}
      <SearchBar action="/notas" label={t("search")} defaultValue={filter.q} keep={{ folder: filter.folder, tag: filter.tag }} />
      {filter.folder || filter.tag || tags.shown.length > 0 ? (
        <Chips label={t("filters")}>
          {filter.folder ? <Chip href={href(filter, { folder: "" })}>{t("clearFolder")}</Chip> : null}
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
