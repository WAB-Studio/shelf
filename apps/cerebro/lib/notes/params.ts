import { z } from "zod";

// A folder holds up to three levels of 120 characters and two slashes (`notes_folder_shape`).
const folderSchema = z.string().trim().max(362);

// The characters `cerebro.tags_of` collects after the `#`, bounded by a note's body.
const tagSchema = z
  .string()
  .trim()
  .transform((tag) => tag.replace(/^#/, "").toLowerCase())
  .pipe(z.string().regex(/^[\p{L}\p{N}_/-]*$/u).max(100_000));

const querySchema = z.string().trim().max(200);

// The one shape of a search or an index request: the page's URL parameters and the MCP tools both parse with it (RC-13, RC-15).
export type NoteFilter = { q: string; folder: string; tag: string };

// A URL parameter may repeat; the first one counts. A field that does not parse is dropped alone, never the whole filter.
export function parseNoteFilter(params: Record<string, string | string[] | undefined>): NoteFilter {
  const field = (schema: z.ZodType<string>, value: string | string[] | undefined) => {
    const parsed = schema.safeParse(Array.isArray(value) ? value[0] : (value ?? ""));
    return parsed.success ? parsed.data : "";
  };
  return { q: field(querySchema, params.q), folder: field(folderSchema, params.folder), tag: field(tagSchema, params.tag) };
}

export const SEARCH_LIMIT = 20;

/** The tools' filter: a field that does not parse is refused by name, never dropped to «everything». */
export function parseNoteFilterStrict(params: { q?: string; folder?: string; tag?: string }): NoteFilter | { invalid: "folder" | "tag" } {
  const folder = folderSchema.safeParse(params.folder ?? "");
  if (!folder.success) return { invalid: "folder" };
  const tag = tagSchema.safeParse(params.tag ?? "");
  if (!tag.success) return { invalid: "tag" };
  return { q: params.q?.trim() ?? "", folder: folder.data, tag: tag.data };
}
