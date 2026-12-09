import { z } from "zod";

import { ADD, OVERWRITE, READ } from "@/lib/mcp/annotations";
import { say } from "@/lib/mcp/shape";

// RC-18 to RC-23, RC-38, RC-39, RC-42: the ten tools, one table. None deletes, empties the trash, restores a version,
// exports or touches a key (RC-38): a tool that does is not here.
const param = (key: string) => say(`mcp.params.${key}`);

const folder = z.string().optional().describe(param("folder"));
const tag = z.string().optional().describe(param("tag"));
const note = z.string().min(1).describe(param("note"));

export const tools = {
  read_index: { annotations: READ, input: z.object({ folder, tag }) },
  search_notes: { annotations: READ, input: z.object({ query: z.string().min(1).max(200).describe(param("query")), folder, tag }) },
  read_note: { annotations: READ, input: z.object({ note, offset: z.number().int().min(0).optional().describe(param("offset")) }) },
  write_note: {
    annotations: OVERWRITE,
    input: z.object({
      title: z.string().describe(param("title")),
      folder: z.string().optional().describe(param("folderWrite")),
      body: z.string().describe(param("body")),
      baseVersion: z.number().int().min(1).optional().describe(param("baseVersion")),
    }),
  },
  edit_note: {
    annotations: OVERWRITE,
    input: z.object({ note, passage: z.string().min(1).describe(param("passage")), replacement: z.string().describe(param("replacement")) }),
  },
  append_diary: { annotations: ADD, input: z.object({ text: z.string().describe(param("entry")) }) },
  list_backlinks: { annotations: READ, input: z.object({ note }) },
  rename_note: {
    annotations: OVERWRITE,
    input: z.object({
      note,
      title: z.string().describe(param("newTitle")),
      baseVersion: z.number().int().min(1).describe(param("baseVersionRename")),
    }),
  },
  save_secret: {
    annotations: OVERWRITE,
    input: z.object({ note: z.string().min(1).describe(param("secretNote")), label: z.string().describe(param("secretLabel")), value: z.string().describe(param("secretValue")) }),
  },
  read_secret: { annotations: READ, input: z.object({ note: z.string().min(1).describe(param("secretNote")), label: z.string().describe(param("secretLabel")) }) },
};

export type ToolName = keyof typeof tools;

export const titleOf = (name: ToolName) => say(`mcp.tools.${name}.title`);
export const descriptionOf = (name: ToolName) => say(`mcp.tools.${name}.description`);
