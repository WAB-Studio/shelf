import { sql } from "drizzle-orm";
import { check, customType, index, integer, pgPolicy, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { nodex } from "./_schema";

export const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

// The characters no file name carries on Windows, macOS and Obsidian (RC-01), as SQL literals: a folder keeps its `/`.
const forbiddenInTitle = sql.raw(String.raw`'\/:*?"<>|#^[]'`);
const forbiddenInFolder = sql.raw(String.raw`'\:*?"<>|#^[]'`);

// A person's note (RC-01). Written only by the definer functions of 0000; the three derived columns are
// computed by the database from `title` and `body` and nobody writes them (RC-03, RC-05, RC-51).
export const notes = nodex.table(
  "notes",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerUserId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: text().notNull(),
    folder: text().notNull().default(""),
    body: text().notNull().default(""),
    version: integer().notNull().default(1),
    savedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    savedFrom: text().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    // As written, first occurrence of each title; matched through `nodex.lower_all`, so case is ignored.
    linkTargets: text()
      .array()
      .notNull()
      .generatedAlwaysAs(sql`nodex.link_targets_of(body)`),
    tags: text()
      .array()
      .notNull()
      .generatedAlwaysAs(sql`nodex.tags_of(body)`),
    search: tsvector()
      .notNull()
      .generatedAlwaysAs(sql`nodex.search_of(title, body)`),
  },
  (t) => [
    uniqueIndex("notes_owner_title_unique")
      .on(t.ownerUserId, sql`lower(${t.title})`)
      .where(sql`${t.deletedAt} is null`),
    index("notes_owner_folder_idx").on(t.ownerUserId, t.folder),
    index("notes_link_targets_idx").using("gin", sql`nodex.lower_all(link_targets)`),
    index("notes_tags_idx").using("gin", t.tags),
    index("notes_search_idx").using("gin", t.search),
    // Typos in titles (RC-51): trigrams of the folded title.
    index("notes_title_trgm_idx").using("gin", sql`nodex.fold(title) extensions.gin_trgm_ops`),
    check("notes_title_shape", sql`char_length(${t.title}) between 1 and 120 and translate(${t.title}, ${forbiddenInTitle}, '') = ${t.title} and left(${t.title}, 1) <> '.' and ${t.title} = btrim(${t.title})`),
    check(
      "notes_folder_shape",
      sql`${t.folder} = '' or (${t.folder} ~ '^[^/.][^/]{0,119}(/[^/.][^/]{0,119}){0,2}$' and translate(${t.folder}, ${forbiddenInFolder}, '') = ${t.folder})`,
    ),
    // The names Windows reserves, with or without an extension, and a folder segment it would silently trim.
    check("notes_title_windows", sql`${t.title} !~* '^(con|prn|aux|nul|com[1-9]|lpt[1-9])([.]|$)'`),
    check(
      "notes_folder_windows",
      sql`${t.folder} !~* '(^|/)(con|prn|aux|nul|com[1-9]|lpt[1-9])([.][^/]*)?(/|$)' and ${t.folder} !~ '[. ](/|$)'`,
    ),
    check("notes_body_length", sql`char_length(${t.body}) <= 100000`),
    check("notes_saved_from_known", sql`${t.savedFrom} in ('web', 'claude')`),
    check("notes_version_positive", sql`${t.version} >= 1`),
    pgPolicy("notes_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.ownerUserId}` }),
  ],
);
