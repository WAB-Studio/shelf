import { z } from "zod";

// The one shape of a search or an index request: the page's URL parameters and the MCP tools both parse with it (RC-13, RC-15).
export const noteFilterSchema = z.object({
  q: z.string().trim().max(200).default(""),
  folder: z.string().trim().max(360).default(""),
  tag: z.string().trim().max(120).transform((tag) => tag.replace(/^#/, "").toLowerCase()).default(""),
});

export type NoteFilter = z.infer<typeof noteFilterSchema>;

// A URL parameter may repeat; the first one counts. A refused value is an empty filter, never an error page.
export function parseNoteFilter(params: Record<string, string | string[] | undefined>): NoteFilter {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const parsed = noteFilterSchema.safeParse({ q: first(params.q), folder: first(params.folder), tag: first(params.tag) });
  return parsed.success ? parsed.data : noteFilterSchema.parse({});
}

export const SEARCH_LIMIT = 20;
