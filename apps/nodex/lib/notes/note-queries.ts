import "server-only";

import { sql } from "drizzle-orm";

import { withNodexDb } from "@/lib/session";
import { idSchema } from "./schema";
import type { Snapshot } from "./blame";
import type { Source } from "./results";
import type { Vigencia } from "./vigencia";

// `nodex.regex_escape` is not the person's to execute, so the same escape is written here.
const ESCAPE = String.raw`regexp_replace(n.title, '([][{}()*+?.\\^$|])', '\\\1', 'g')`;
// The code a link does not live in (RC-03): the pattern of `nodex.link_targets_of`, in two parts. The fences go from the
// whole body; the inline spans go from each line alone, to find the line that links, while the line shown keeps its code.
const FENCES = "```[^`]*(?:`{1,2}[^`]+)*```|~~~[^~]*(?:~{1,2}[^~]+)*~~~";
const INLINE_CODE = "``(?:[^`\\n]|`(?!`))+``|`[^`\\n]+`";
const LINK_LINE =String.raw`'\[\[\s*' || ${ESCAPE} || '\s*([|#][^\]]*)?\]\]'`;

export type Backlink = { id: string; title: string; folder: string; line: string };
export type NoteDetail = {
  id: string;
  title: string;
  folder: string;
  body: string;
  version: number;
  savedAt: Date;
  savedFrom: Source;
  tags: string[];
  linkTargets: string[];
  backlinks: Backlink[];
  // RC-53: where the note stands among the notes that replace one another.
  vigencia: Vigencia;
  // RC-57: the versions it kept, oldest first, when asked for; the note itself is not among them.
  versions: Snapshot[];
};

type DetailRow = Omit<NoteDetail, "savedAt" | "savedFrom" | "backlinks" | "linkTargets" | "versions"> & { saved_at: string; saved_from: Source; link_targets: string[]; versions: { body: string; savedAt: string }[]; backlinks: { id: string; title: string; folder: string; line: string | null }[] };

// RC-59, RC-04: one live note with the notes that link to it, newest first, each with the line that holds the link.
// A trashed note, an unknown id and a malformed one are all null. A caller that needs no backlinks or no body
// says so and does not pay for the scan or the transfer. `versions` brings the last 200 versions kept (at most 1.5 million
// characters of them) in the same statement, for the age of each line (RC-57).
export async function readNote(id: string, { backlinks: withBacklinks = true, body: withBody = true, versions: withVersions = false } = {}): Promise<NoteDetail | null> {
  if (!idSchema.safeParse(id).success) return null;
  const [row] = await withNodexDb((tx) =>
    tx.execute<DetailRow>(
      sql`select n.id, n.title, n.folder, ${withBody ? sql`n.body` : sql`''::text as body`}, n.version, n.saved_at, n.saved_from, n.tags, n.link_targets, nodex.vigencia_of(n.id) as vigencia,
                 ${withVersions ? sql`coalesce((select jsonb_agg(jsonb_build_object('body', v.body, 'savedAt', v.saved_at) order by v.version)
                             from (select b.version, b.body, b.saved_at, sum(char_length(b.body)) over (order by b.version desc) as total
                                     from nodex.note_versions b where b.note_id = n.id order by b.version desc limit 200) v
                            where v.total <= 1500000), '[]'::jsonb)` : sql`'[]'::jsonb`} as versions,
                 ${withBacklinks ? sql`coalesce((select jsonb_agg(b order by b.saved_at desc)
                             from (select k.id, k.title, k.folder, k.saved_at,
                                          (select left(l, 400) from regexp_split_to_table(regexp_replace(k.body, ${FENCES}::text, ' ', 'g'), E'\n') l where regexp_replace(l, ${INLINE_CODE}::text, ' ', 'g') ~* (${sql.raw(LINK_LINE)}) limit 1) as line
                                     from nodex.notes k
                                    where k.deleted_at is null and k.id <> n.id and nodex.lower_all(k.link_targets) @> array[lower(n.title)]) b),
                          '[]'::jsonb)` : sql`'[]'::jsonb`} as backlinks
            from nodex.notes n
           where n.id = ${id} and n.deleted_at is null`,
    ),
  );
  if (!row) return null;
  const { saved_at, saved_from, link_targets, backlinks, versions, ...rest } = row;
  return {
    ...rest,
    savedAt: new Date(saved_at),
    savedFrom: saved_from,
    linkTargets: link_targets,
    versions: versions.map((version) => ({ body: version.body, savedAt: new Date(version.savedAt) })),
    backlinks: backlinks.map((link) => ({ ...link, line: link.line?.trim() ?? "" })),
  };
}

export type VersionEntry = { version: number; savedAt: Date; savedFrom: Source; size: number; title: string; folder: string };
export type History = { id: string; title: string; current: number; versions: VersionEntry[]; chosen: { version: number; body: string; previous: string | null } | null };

// RC-07, RC-63: every version of a live note, the current one first, and the body of the one asked for with the one before it.
export async function readHistory(id: string, chosen: number | null): Promise<History | null> {
  if (!idSchema.safeParse(id).success) return null;
  const [row] = await withNodexDb((tx) =>
    tx.execute<{ title: string; current: number; versions: { version: number; saved_at: string; saved_from: Source; size: number; title: string; folder: string }[]; body: string | null; previous: string | null }>(
      sql`with v as (
                select k.version, k.saved_at, k.saved_from, char_length(k.body) as size, k.title, k.folder, k.body from nodex.notes k where k.id = ${id}
                union all
                select b.version, b.saved_at, b.saved_from, char_length(b.body), b.title, b.folder, b.body from nodex.note_versions b where b.note_id = ${id})
          select n.title, n.version as current,
                 coalesce((select jsonb_agg(to_jsonb(v) - 'body' order by v.version desc) from v), '[]'::jsonb) as versions,
                 (select v.body from v where v.version = ${chosen}) as body,
                 (select v.body from v where v.version = ${chosen}::integer - 1) as previous
            from nodex.notes n
           where n.id = ${id} and n.deleted_at is null`,
    ),
  );
  if (!row) return null;
  return {
    id,
    title: row.title,
    current: row.current,
    versions: row.versions.map((entry) => ({ version: entry.version, savedAt: new Date(entry.saved_at), savedFrom: entry.saved_from, size: entry.size, title: entry.title, folder: entry.folder })),
    chosen: chosen !== null && row.body !== null ? { version: chosen, body: row.body, previous: row.previous } : null,
  };
}

export type TrashedNote = { id: string; title: string; folder: string; deletedAt: Date };

// RC-08: the notes in Papelera, the latest first.
export function readTrash(): Promise<TrashedNote[]> {
  return withNodexDb((tx) =>
    tx
      .execute<{ id: string; title: string; folder: string; deleted_at: string }>(
        sql`select k.id, k.title, k.folder, k.deleted_at from nodex.notes k where k.deleted_at is not null order by k.deleted_at desc`,
      )
      .then((rows) => rows.map((row) => ({ id: row.id, title: row.title, folder: row.folder, deletedAt: new Date(row.deleted_at) }))),
  );
}

export type TrashedBody = { id: string; title: string; folder: string; body: string; deletedAt: Date };

// RC-08: one note in Papelera with its text, to read it before restoring it; null when it is not there.
export async function readTrashedNote(id: string): Promise<TrashedBody | null> {
  if (!idSchema.safeParse(id).success) return null;
  const [row] = await withNodexDb((tx) =>
    tx.execute<{ id: string; title: string; folder: string; body: string; deleted_at: string }>(sql`select k.id, k.title, k.folder, k.body, k.deleted_at from nodex.notes k where k.id = ${id} and k.deleted_at is not null`),
  );
  return row ? { id: row.id, title: row.title, folder: row.folder, body: row.body, deletedAt: new Date(row.deleted_at) } : null;
}

// RC-59: the title of one note in Papelera, for the notice that offers to undo moving it there; null when it is not there.
export async function readTrashedTitle(id: string): Promise<string | null> {
  if (!idSchema.safeParse(id).success) return null;
  const [row] = await withNodexDb((tx) => tx.execute<{ title: string }>(sql`select k.title from nodex.notes k where k.id = ${id} and k.deleted_at is not null`));
  return row?.title ?? null;
}
