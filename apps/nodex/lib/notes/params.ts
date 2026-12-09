import { z } from "zod";

import { folderSchema } from "./schema";

// The characters `nodex.tags_of` collects after the `#`, bounded by a note's body.
const tagSchema = z
  .string()
  .trim()
  .transform((tag) => tag.replace(/^#/, "").toLowerCase())
  .pipe(z.string().regex(/^(?:\p{L}[\p{L}\p{N}_/-]*)?$/u).max(100_000));

const querySchema = z.string().trim().max(200);

// The one shape of a search or an index request: the page's URL parameters and the MCP tools both parse with it (RC-51, RC-15).
export type NoteFilter = { q: string; folder: string; tag: string };

const FIELDS: Record<keyof NoteFilter, z.ZodType<string>> = { q: querySchema, folder: folderSchema, tag: tagSchema };

type Params = Record<string, string | string[] | undefined>;

// A URL parameter may repeat; the first one counts. One field's parse, the same whichever policy reads it.
function parseField(name: keyof NoteFilter, params: Params): { value: string } | { invalid: keyof NoteFilter } {
  const raw = params[name];
  const parsed = FIELDS[name].safeParse(Array.isArray(raw) ? raw[0] : (raw ?? ""));
  return parsed.success ? { value: parsed.data } : { invalid: name };
}

// The page's policy: a field that does not parse is dropped alone, never the whole filter.
export function parseNoteFilter(params: Params): NoteFilter {
  const read = (name: keyof NoteFilter) => {
    const field = parseField(name, params);
    return "value" in field ? field.value : "";
  };
  return { q: read("q"), folder: read("folder"), tag: read("tag") };
}

/** The tools' policy: a field that does not parse is refused by name, never dropped to «everything». */
export function parseNoteFilterStrict(params: Params): NoteFilter | { invalid: keyof NoteFilter } {
  const filter: Partial<NoteFilter> = {};
  for (const name of Object.keys(FIELDS) as (keyof NoteFilter)[]) {
    const field = parseField(name, params);
    if ("invalid" in field) return field;
    filter[name] = field.value;
  }
  return filter as NoteFilter;
}

export const SEARCH_LIMIT = 20;
