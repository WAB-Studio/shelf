import "server-only";

import type { CallToolResult, ServerContext } from "@modelcontextprotocol/server";
import { answerCommandsOnce } from "@repo/mcp-commands";
import { createMcpHandler } from "mcp-handler";
import type { z } from "zod";

import { dueWords, getWord, gradeWord, saveWord, searchWords } from "@/lib/mcp/queries";
import { tools, type ToolName } from "@/lib/mcp/tools";
import { actAsReader, withHeldDb, withReaderDb } from "@/lib/session";

import mcp from "../../messages/mcp.json";
import pkg from "../../package.json";

const SEARCH_LIMIT = 20;
const DUE_LIMIT = 5;

type Answer = { value: Record<string, unknown>; refused?: true };

const handlers: { [K in ToolName]: (reader: string, input: z.infer<(typeof tools)[K]["input"]>) => Promise<Answer> } = {
  async search_words(_reader, input) {
    const words = await withReaderDb((tx) => searchWords(tx, input.query, input.limit ?? SEARCH_LIMIT));
    return { value: { words } };
  },

  async get_word(_reader, input) {
    return { value: await withReaderDb((tx) => getWord(tx, input.word)) };
  },

  async save_word(reader, input) {
    const saved = await withReaderDb((tx) => saveWord(tx, reader, input));
    if (saved.status === "quota") return { value: { error: mcp.errors.quota }, refused: true };
    if (saved.status !== "ok") throw new Error(`save answered ${saved.status}`);
    return { value: saved };
  },

  async due_words(_reader, input) {
    const words = await withReaderDb((tx) => dueWords(tx, Date.now(), input.limit ?? DUE_LIMIT));
    return { value: { words } };
  },

  async grade_word(_reader, input) {
    return { value: await withReaderDb((tx) => gradeWord(tx, input.word, input.grade, Date.now())) };
  },
};

// The reader the route's `verify` put in `extra`, and nothing else: no tool takes a reader from its arguments.
function readerOf(ctx: ServerContext): string | null {
  const reader = ctx.http?.authInfo?.extra?.readerId;
  return typeof reader === "string" && reader !== "" ? reader : null;
}

const reply = (value: unknown, isError = false): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
  ...(isError ? { isError: true } : {}),
});

// Every tool runs as the caller, so the policies scope it as they scope the copy. A failure answers a sentence,
// never the driver's message: it carries the query.
async function run(ctx: ServerContext, name: ToolName, input: unknown): Promise<CallToolResult> {
  const reader = readerOf(ctx);
  if (reader === null) return reply({ error: mcp.errors.unauthorized }, true);
  try {
    const handle = handlers[name] as (reader: string, input: unknown) => Promise<Answer>;
    const answer = await actAsReader(reader, () => handle(reader, input));
    return reply(answer.value, answer.refused === true);
  } catch (error) {
    console.error("mcp tool failed:", name, error instanceof Error ? error.name : "unknown");
    return reply({ error: mcp.errors.unknown }, true);
  }
}

export function buildHandler(): (request: Request) => Promise<Response> {
  return createMcpHandler(
    (server) => {
      // Nexus resends a command until it hears back: `save_word` and `grade_word` answer their `nexus/commandId` once.
      answerCommandsOnce(server, {
        schema: "reading",
        hold: (ctx, fn) => {
          const reader = readerOf(ctx);
          if (reader === null) return Promise.resolve(reply({ error: mcp.errors.unauthorized }, true));
          return actAsReader(reader, () => withHeldDb((tx) => fn((statement) => tx.execute(statement))));
        },
        refuse: (why) => reply({ error: mcp.errors.command[why], code: why }, true),
      });
      for (const name of Object.keys(tools) as ToolName[]) {
        const spec = tools[name];
        const text = mcp.tools[name];
        server.registerTool(
          name,
          { title: text.title, description: text.description, inputSchema: spec.input as z.ZodObject, annotations: spec.annotations },
          (input: unknown, ctx: ServerContext) => run(ctx, name, input),
        );
      }
    },
    { serverInfo: { name: "wordbook", version: pkg.version }, instructions: mcp.instructions },
  );
}
