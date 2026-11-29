import "server-only";

import type { CallToolResult, ServerContext } from "@modelcontextprotocol/server";
import { sql } from "drizzle-orm";
import { createMcpHandler } from "mcp-handler";
import type { z } from "zod";

import { env } from "@/lib/env";
import { descriptionOf, titleOf, tools, type ToolName } from "@/lib/mcp/tools";
import { dbFacts, failureText, fitting, groupIndex, occurrences, pageOf, refusalText, renderAnswer, say } from "@/lib/mcp/shape";
import { bogotaNow, DIARY_FOLDER, diaryLine, parseDiaryEntry } from "@/lib/notes/diary";
import { findSecret } from "@/lib/notes/privacy";
import { readNote, type NoteDetail } from "@/lib/notes/note-queries";
import { parseNoteFilterStrict, type NoteFilter } from "@/lib/notes/params";
import { readIndex, searchNotes } from "@/lib/notes/queries";
import { failureOf, idSchema, newNoteSchema } from "@/lib/notes/schema";
import { appendToNote, editNote, saveNote, type NoteState, type WriteResult } from "@/lib/notes/write";
import { actAsKeyOwner, withCerebroDb } from "@/lib/session";

import pkg from "../../package.json";

export const ISSUER = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
export const RESOURCE_METADATA_PATH = "/.well-known/oauth-protected-resource/mcp";

type Answer = { value: Record<string, unknown>; refused?: true };
const done = (value: Record<string, unknown>): Answer => ({ value });
const refuse = (error: string, extra: Record<string, unknown> = {}): Answer => ({ value: { error, ...extra }, refused: true });

// RNC-03: the budgets a list takes, so the answer around it stays under 60 000 characters.
const LIST_BUDGET = 50_000;
const BACKLINKS_BUDGET = 10_000;
const LINKS_BUDGET = 4_000;
const TAGS_BUDGET = 2_000;

const cutNote = () => say("mcp.answers.cut");
const iso = (date: Date) => date.toISOString();

// The title is unique among live notes without regard to case (RC-01); the stored one is what a save must name.
async function byTitle(title: string): Promise<{ id: string; title: string; folder: string } | null> {
  const rows = await withCerebroDb((tx) =>
    tx.execute<{ id: string; title: string; folder: string }>(
      sql`select id, title, folder from cerebro.notes where deleted_at is null and lower(title) = lower(${title.normalize("NFC").trim()})`,
    ),
  );
  return rows[0] ?? null;
}

// RC-20: a note is named by its id or by its title; a title that looks like an id is still a title.
async function openNote(ref: string): Promise<NoteDetail | null> {
  if (idSchema.safeParse(ref).success) {
    const note = await readNote(ref);
    if (note) return note;
  }
  const found = await byTitle(ref);
  return found ? readNote(found.id) : null;
}

// RC-15: a folder or tag that does not parse is refused, never read as «everything».
function filterOf(params: { q?: string; folder?: string; tag?: string }): NoteFilter | Answer {
  const filter = parseNoteFilterStrict(params);
  return "invalid" in filter ? refuse(say(filter.invalid === "folder" ? "mcp.errors.filterFolder" : "mcp.errors.filterTag")) : filter;
}

async function linksOut(id: string): Promise<string[]> {
  const rows = await withCerebroDb((tx) => tx.execute<{ link_targets: string[] }>(sql`select link_targets from cerebro.notes where id = ${id}`));
  return rows[0]?.link_targets ?? [];
}

// The body a version held: what a write replaced is the version before the one it made.
async function bodyOfVersion(id: string, version: number): Promise<string | null> {
  const rows = await withCerebroDb((tx) => tx.execute<{ body: string }>(sql`select body from cerebro.note_versions where note_id = ${id} and version = ${version}`));
  return rows[0]?.body ?? null;
}

const stateOf = (note: NoteState) => ({ id: note.id, title: note.title, folder: note.folder, version: note.version, savedAt: iso(note.savedAt), savedFrom: note.savedFrom });

// RC-25: what a write replaced, in the first page; `read_note` pages the rest.
async function replaced(id: string, version: number) {
  const body = await bodyOfVersion(id, version);
  return body === null ? null : pageOf(body, 0);
}

// A write's refusal, as a sentence and the facts Claude needs to go on (RC-09, RC-21).
function refusalOf(result: Extract<WriteResult, { ok: false }>): Answer {
  if (result.reason === "conflict") return refuse(say("mcp.errors.conflict"), { current: { ...stateOf(result.current), body: pageOf(result.current.body, 0) } });
  return refuse(refusalText(result.reason), result.otherId ? { otherId: result.otherId } : {});
}

const handlers: { [K in ToolName]: (input: z.infer<(typeof tools)[K]["input"]>) => Promise<Answer> } = {
  async read_index(input) {
    const filter = filterOf(input);
    if ("value" in filter) return filter;
    const entries = (await readIndex(filter)).map((entry) => ({ ...entry, savedAt: iso(entry.savedAt) }));
    const { items, cut, omittedFolders, shortenedFolders } = groupIndex(entries, LIST_BUDGET);
    return done({ today: bogotaNow().date, total: entries.length, notes: items, ...(cut ? { truncated: true, omittedFolders, shortenedFolders, note: cutNote() } : {}) });
  },

  async search_notes(input) {
    const filter = filterOf({ q: input.query, folder: input.folder, tag: input.tag });
    if ("value" in filter) return filter;
    const hits = (await searchNotes(filter)).map((hit) => ({ ...hit, savedAt: iso(hit.savedAt) }));
    const { items, cut } = fitting(hits, LIST_BUDGET);
    return done({ notes: items, ...(cut ? { truncated: true, note: cutNote() } : {}) });
  },

  async read_note(input) {
    const note = await openNote(input.note);
    if (!note) return refuse(say("mcp.errors.notFound"));
    const targets = await linksOut(note.id);
    const { body, backlinks, savedAt, tags, ...rest } = note;
    const page = pageOf(body, input.offset ?? 0);
    const linksIn = fitting(backlinks, BACKLINKS_BUDGET);
    const out = fitting(targets, LINKS_BUDGET);
    const shownTags = fitting(tags, TAGS_BUDGET);
    return done({
      ...rest,
      tags: shownTags.items,
      savedAt: iso(savedAt),
      body: page.text,
      offset: page.offset,
      truncated: page.truncated,
      nextOffset: page.nextOffset,
      linksOut: out.items,
      linksIn: linksIn.items,
      ...(out.cut || linksIn.cut || shownTags.cut ? { listsCut: true } : {}),
    });
  },

  async write_note(input) {
    // A replace saves under the stored title and keeps the stored folder unless one is named.
    const stored = input.baseVersion === undefined ? null : await byTitle(input.title);
    if (input.baseVersion !== undefined && !stored) return refuse(say("mcp.errors.notFound"));
    const parsed = newNoteSchema.safeParse({ title: stored?.title ?? input.title, folder: input.folder ?? stored?.folder ?? "", body: input.body });
    if (!parsed.success) return refuse(failureText(failureOf(parsed.error)));
    if (input.baseVersion === undefined || !stored) {
      const result = await saveNote({ id: null, baseVersion: null, ...parsed.data }, "claude");
      return result.ok ? done({ status: result.status, ...stateOf(result.note) }) : refusalOf(result);
    }
    const id = stored.id;
    const result = await saveNote({ id, baseVersion: input.baseVersion, ...parsed.data }, "claude");
    if (!result.ok) return refusalOf(result);
    return done({ status: result.status, ...stateOf(result.note), replaced: await replaced(id, input.baseVersion) });
  },

  async edit_note(input) {
    const note = await openNote(input.note);
    if (!note) return refuse(say("mcp.errors.notFound"));
    const id = note.id;
    const passage = input.passage.normalize("NFC");
    const replacement = input.replacement.normalize("NFC");
    const count = occurrences(note.body, passage);
    if (count !== 1) return refuse(say(count === 0 ? "mcp.errors.noMatch" : "mcp.errors.manyMatches", { count }), { count });
    const at = note.body.indexOf(passage);
    const parsed = newNoteSchema.safeParse({ title: note.title, folder: note.folder, body: note.body.slice(0, at) + replacement + note.body.slice(at + passage.length) });
    if (!parsed.success) return refuse(failureText(failureOf(parsed.error)));
    const result = await editNote({ id, passage, replacement }, "claude");
    if (!result.ok) return refusalOf(result);
    // The note changed between the read and the write.
    if (result.status === "no_match" || result.status === "many_matches") {
      return refuse(say(result.status === "no_match" ? "mcp.errors.noMatch" : "mcp.errors.manyMatches", { count: result.changed ?? 0 }), { count: result.changed ?? 0 });
    }
    return done({ status: result.status, ...stateOf(result.note), replaced: await replaced(id, result.note.version - 1) });
  },

  async append_diary(input) {
    const entry = parseDiaryEntry(input.text);
    if (entry.error) return refuse(say(`today.${entry.error}`));
    const secret = findSecret(entry.line);
    if (secret) return refuse(failureText({ field: "body", code: "secret" as const, ...secret }));
    const { date, time } = bogotaNow();
    const line = diaryLine(time, entry.line);
    const result = await appendToNote({ title: date, line, folder: DIARY_FOLDER }, "claude");
    return result.ok ? done({ line, date, id: result.note.id, version: result.note.version }) : refusalOf(result);
  },

  async list_backlinks(input) {
    const note = await openNote(input.note);
    if (!note) return refuse(say("mcp.errors.notFound"));
    const { items, cut } = fitting(note.backlinks, LIST_BUDGET);
    return done({ title: note.title, backlinks: items, ...(cut ? { truncated: true, note: cutNote() } : {}) });
  },
};

// The owner `withMcpAuth` carries, put there by the route's `verify` alone.
function ownerOf(ctx: ServerContext): string | null {
  const owner = ctx.http?.authInfo?.extra?.ownerUserId;
  return typeof owner === "string" && owner !== "" ? owner : null;
}

// Every tool runs as the key's owner, so the policies scope it as they scope that person's screens. A failure
// answers a sentence, never the driver's message: it carries the query.
async function run(ctx: ServerContext, name: ToolName, tool: () => Promise<Answer>): Promise<CallToolResult> {
  const owner = ownerOf(ctx);
  const reply = (value: unknown, isError = false): CallToolResult => {
    const { text, over } = renderAnswer(value);
    return { content: [{ type: "text", text }], ...(isError || over ? { isError: true } : {}) };
  };
  if (owner === null) return reply({ error: say("mcp.errors.unauthorized") }, true);
  try {
    const answer = await actAsKeyOwner(owner, tool);
    return reply(answer.value, answer.refused === true);
  } catch (error) {
    console.error("mcp tool failed:", name, error instanceof Error ? error.name : "unknown", dbFacts(error));
    return reply({ error: say("mcp.errors.unknown") }, true);
  }
}

export function buildHandler(): (request: Request) => Promise<Response> {
  return createMcpHandler(
    (server) => {
      for (const name of Object.keys(tools) as ToolName[]) {
        const spec = tools[name];
        const handle = handlers[name] as (input: unknown) => Promise<Answer>;
        server.registerTool(name, { title: titleOf(name), description: descriptionOf(name), inputSchema: spec.input as z.ZodObject, annotations: spec.annotations }, (input: unknown, ctx: ServerContext) =>
          run(ctx, name, () => handle(input)),
        );
      }
    },
    { serverInfo: { name: "cerebro", version: pkg.version }, instructions: say("mcp.instructions") },
  );
}
