import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import type { CallToolResult, ServerContext } from "@modelcontextprotocol/server";
import { sql } from "drizzle-orm";
import { answerCommandsOnce } from "@repo/mcp-commands";
import { createMcpHandler } from "mcp-handler";
import type { z } from "zod";

import { env } from "@/lib/env";
import { keyCaller } from "@/lib/keys";
import { descriptionOf, titleOf, tools, type ToolName } from "@/lib/mcp/tools";
import { dbFacts, failureText, fitting, groupIndex, missingNote, occurrences, pageOf, refusalText, renderAnswer, say } from "@/lib/mcp/shape";
import { bogotaNow, DIARY_FOLDER, diaryLine, parseDiaryEntry } from "@/lib/notes/diary";
import { agedRanges, lineDates } from "@/lib/notes/blame";
import { readHints } from "@/lib/notes/hint-queries";
import { findSecret } from "@/lib/notes/privacy";
import { readNote, readTrashedNote, type NoteDetail } from "@/lib/notes/note-queries";
import { parseNoteFilterStrict, type NoteFilter } from "@/lib/notes/params";
import { noteByTitle, readIndex, searchNotes } from "@/lib/notes/queries";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";
import { replacedBrief, vigenciaBrief } from "@/lib/notes/vigencia";
import { alertDue, alertRevoked } from "@/lib/secrets/alert";
import { SecretsKeyError } from "@/lib/secrets/crypto";
import { revealSender } from "@/lib/secrets/mailer";
import { listSecretLabels, revealSecret, saveSecret } from "@/lib/secrets/queries";
import { takeAlerts } from "@/lib/secrets/pending";
import { saveSecretSchema, secretProblem, secretRefSchema } from "@/lib/secrets/schema";
import { appendToNote, editNote, renameNote, saveNote, type NoteState, type WriteResult } from "@/lib/notes/write";
import { actAsKeyOwner, withHeldDb, withNodexDb } from "@/lib/session";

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

// RC-20: a note is named by its id or by its title; a title that looks like an id is still a title.
async function openNote(ref: string, options?: { backlinks?: boolean; body?: boolean; versions?: boolean }): Promise<NoteDetail | null> {
  const note = await readNote(ref, options);
  if (note) return note;
  const found = await noteByTitle(ref, { body: false });
  return found ? readNote(found.id, options) : null;
}

// RC-105: a ref that is the id of the caller's note in «Papelera» says so; a title never does, since a trashed note's title is
// free and may name another note. RLS keeps another person's trashed note a plain miss.
async function missing(ref: string): Promise<Answer> {
  const { error, ...extra } = missingNote(await readTrashedNote(ref));
  return refuse(error, extra);
}

// RC-15: a filter field that does not parse is refused by name.
const filterRefusal = (field: keyof NoteFilter) => refuse(say(`mcp.errors.filter.${field}`));

// RC-22: a passage that is not there once, with how many times it is.
const matchRefusal = (count: number) => refuse(say(count === 0 ? "mcp.errors.noMatch" : "mcp.errors.manyMatches", { count }), { count });

// The body a version held: what a write replaced is the version before the one it made.
async function bodyOfVersion(id: string, version: number): Promise<string | null> {
  const rows = await withNodexDb((tx) => tx.execute<{ body: string }>(sql`select body from nodex.note_versions where note_id = ${id} and version = ${version}`));
  return rows[0]?.body ?? null;
}

// RC-55: the notes that look like the same topic as the one just written and say nothing; one query, none when there are none.
async function relatedTo(id: string) {
  const hints = await readHints(id);
  return hints.length > 0 ? { related: hints.map(({ title, folder }) => ({ title, folder })) } : {};
}

const stateOf = (note: NoteState) => ({ id: note.id, title: note.title, folder: note.folder, version: note.version, savedAt: iso(note.savedAt), savedFrom: note.savedFrom });

// RC-42: what a write replaced, in the first page; `read_note` pages the rest.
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
    const filter = parseNoteFilterStrict(input);
    if ("invalid" in filter) return filterRefusal(filter.invalid);
    const entries = (await readIndex(filter)).map(({ vigencia, savedAt, ...entry }) => ({ ...entry, savedAt: iso(savedAt), ...replacedBrief(vigencia) }));
    const { items, cut, omittedFolders, shortenedFolders } = groupIndex(entries, LIST_BUDGET);
    return done({ today: bogotaNow().date, total: entries.length, notes: items, ...(cut ? { truncated: true, omittedFolders, shortenedFolders, note: cutNote() } : {}) });
  },

  async search_notes(input) {
    const filter = parseNoteFilterStrict({ q: input.query, folder: input.folder, tag: input.tag });
    if ("invalid" in filter) return filterRefusal(filter.invalid);
    const hits = (await searchNotes(filter)).map(({ vigencia, savedAt, ...hit }) => ({ ...hit, savedAt: iso(savedAt), ...replacedBrief(vigencia) }));
    const { items, cut } = fitting(hits, LIST_BUDGET);
    return done({ notes: items, ...(cut ? { truncated: true, note: cutNote() } : {}) });
  },

  async read_note(input) {
    const note = await openNote(input.note, { versions: true });
    if (!note) return missing(input.note);
    const { body, backlinks, savedAt, tags, linkTargets, vigencia, versions, ...rest } = note;
    // RC-57: the date each line was last written, from the versions kept and the note itself; only the old lines are answered.
    const aged = agedRanges(body, lineDates([...versions, { body, savedAt }]), new Date());
    const page = pageOf(body, input.offset ?? 0);
    const linksIn = fitting(backlinks, BACKLINKS_BUDGET);
    const out = fitting(linkTargets, LINKS_BUDGET);
    const shownTags = fitting(tags, TAGS_BUDGET);
    // RC-40: the labels of the secrets kept beside the note, never a value; RC-45: `onlyMe` marks the ones Claude cannot read.
    const secrets = (await listSecretLabels(note.id)).map((secret) => ({ label: secret.label, ...(secret.onlyMe ? { onlyMe: true } : {}) }));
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
      secrets,
      ...vigenciaBrief(vigencia),
      ...(aged.length > 0 ? { aged } : {}),
      ...(out.cut || linksIn.cut || shownTags.cut ? { listsCut: true } : {}),
    });
  },

  async write_note(input) {
    // A replace keeps the stored folder unless one is named; the database keeps the stored spelling of the title.
    const stored = input.baseVersion === undefined ? null : await noteByTitle(input.title);
    if (input.baseVersion !== undefined && !stored) return missing(input.title);
    const parsed = newNoteSchema.safeParse({ title: input.title, folder: input.folder ?? stored?.folder ?? "", body: input.body });
    if (!parsed.success) return refuse(failureText(failureOf(parsed.error)));
    const result = await saveNote({ id: stored?.id ?? null, baseVersion: input.baseVersion ?? null, ...parsed.data }, "claude");
    if (!result.ok) return refusalOf(result);
    if (!stored) return done({ status: result.status, ...stateOf(result.note), ...(await relatedTo(result.note.id)) });
    // Saved against the version read, so the body read is the body replaced.
    const before = stored.version === input.baseVersion ? pageOf(stored.body, 0) : await replaced(stored.id, input.baseVersion!);
    return done({ status: result.status, ...stateOf(result.note), replaced: before, ...(await relatedTo(result.note.id)) });
  },

  async edit_note(input) {
    const note = await openNote(input.note, { backlinks: false });
    if (!note) return missing(input.note);
    const passage = input.passage.normalize("NFC");
    const replacement = input.replacement.normalize("NFC");
    const count = occurrences(note.body, passage);
    if (count !== 1) return matchRefusal(count);
    const at = note.body.indexOf(passage);
    const parsed = newNoteSchema.safeParse({ title: note.title, folder: note.folder, body: note.body.slice(0, at) + replacement + note.body.slice(at + passage.length) });
    if (!parsed.success) return refuse(failureText(failureOf(parsed.error)));
    const result = await editNote({ id: note.id, passage, replacement }, "claude");
    if (!result.ok) return refusalOf(result);
    // The note changed between the read and the write.
    if (result.status === "no_match" || result.status === "many_matches") return matchRefusal(result.changed ?? 0);
    const before = result.note.version - 1 === note.version ? pageOf(note.body, 0) : await replaced(note.id, result.note.version - 1);
    return done({ status: result.status, ...stateOf(result.note), replaced: before, ...(await relatedTo(result.note.id)) });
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

  // RC-39: the links in the other notes follow the new title in the same transaction (RC-06).
  async rename_note(input) {
    const note = await openNote(input.note, { body: false, backlinks: false });
    if (!note) return missing(input.note);
    const parsed = newNoteSchema.safeParse({ title: input.title, folder: note.folder, body: "" });
    if (!parsed.success) return refuse(failureText(failureOf(parsed.error)));
    const result = await renameNote({ id: note.id, baseVersion: input.baseVersion, title: parsed.data.title }, "claude");
    if (!result.ok) return refusalOf(result);
    return done({ status: result.status, previousTitle: note.title, ...stateOf(result.note), linksRewrittenIn: result.changed ?? 0 });
  },

  // RC-40: the value goes in encrypted and never comes back in an answer of a write.
  async save_secret(input) {
    const note = await openNote(input.note, { body: false, backlinks: false });
    if (!note) return missing(input.note);
    const parsed = saveSecretSchema.safeParse({ noteId: note.id, label: input.label, value: input.value });
    if (!parsed.success) return refuse(say(`secrets.problems.${secretProblem(parsed.error)}`));
    try {
      const status = await saveSecret(parsed.data);
      if (status === "only_me") return refuse(say("mcp.errors.onlyMeKept"));
      return status === "note_not_found" ? await missing(input.note) : done({ status, note: note.title, label: parsed.data.label });
    } catch (error) {
      if (error instanceof SecretsKeyError) return refuse(say("secrets.problems.keyMissing"));
      throw error;
    }
  },

  // RC-43: the read is logged before the value leaves, and the owner is mailed after it.
  async read_secret(input) {
    const note = await openNote(input.note, { body: false, backlinks: false });
    if (!note) return missing(input.note);
    const parsed = secretRefSchema.safeParse({ noteId: note.id, label: input.label });
    if (!parsed.success) return refuse(say(`secrets.problems.${secretProblem(parsed.error)}`));
    const keyHash = calling.getStore()?.keyHash;
    const caller = keyHash ? await keyCaller(keyHash) : null;
    if (!caller) return refuse(say("mcp.errors.unauthorized"));
    try {
      const revealed = await revealSecret(parsed.data.noteId, parsed.data.label, { source: "claude", via: caller.via, callerId: caller.callerId });
      if (revealed.status === "missing") return refuse(say("mcp.errors.noSecret"));
      if (revealed.status === "only_me") return refuse(say("mcp.errors.onlyMe"));
      const logUrl = `${ISSUER}/claude/lecturas`;
      if (revealed.status === "revoked") {
        await alertRevoked({ email: caller.email, via: caller.via, count: revealed.attempted, period: revealed.period, logUrl }, revealSender());
        return refuse(say("mcp.errors.tooManyReads", { count: revealed.attempted, period: say(`secrets.alert.period.${revealed.period}`) }));
      }
      await alertDue({ claim: () => takeAlerts(caller.ownerId), justRead: revealed.revealId, logUrl, send: revealSender() });
      return done({ note: note.title, label: parsed.data.label, value: revealed.value });
    } catch (error) {
      if (error instanceof SecretsKeyError) return refuse(say("secrets.problems.keyMissing"));
      throw error;
    }
  },

  async list_backlinks(input) {
    const note = await openNote(input.note, { body: false });
    if (!note) return missing(input.note);
    const { items, cut } = fitting(note.backlinks, LIST_BUDGET);
    return done({ title: note.title, backlinks: items, ...(cut ? { truncated: true, note: cutNote() } : {}) });
  },
};

// The key the running call came in on, for the tools that log who read what.
const calling = new AsyncLocalStorage<{ keyHash: string | undefined }>();

// The owner `withMcpAuth` carries, put there by the route's `verify` alone.
function ownerOf(ctx: ServerContext): string | null {
  const owner = ctx.http?.authInfo?.extra?.ownerUserId;
  return typeof owner === "string" && owner !== "" ? owner : null;
}

// The answers that came out too long after the tool had already done its work.
const overAnswers = new WeakSet<CallToolResult>();

const reply = (value: unknown, isError = false): CallToolResult => {
  const { text, over } = renderAnswer(value);
  const result: CallToolResult = { content: [{ type: "text", text }], ...(isError || over ? { isError: true } : {}) };
  if (over && !isError) overAnswers.add(result);
  return result;
};

// Every tool runs as the key's owner, so the policies scope it as they scope that person's screens. A failure
// answers a sentence, never the driver's message: it carries the query.
async function run(ctx: ServerContext, name: ToolName, tool: () => Promise<Answer>): Promise<CallToolResult> {
  const owner = ownerOf(ctx);
  if (owner === null) return reply({ error: say("mcp.errors.unauthorized") }, true);
  try {
    const keyHash = ctx.http?.authInfo?.extra?.keyHash;
    const answer = await calling.run({ keyHash: typeof keyHash === "string" ? keyHash : undefined }, () => actAsKeyOwner(owner, tool));
    return reply(answer.value, answer.refused === true);
  } catch (error) {
    console.error("mcp tool failed:", name, error instanceof Error ? error.name : "unknown", dbFacts(error));
    return reply({ error: say("mcp.errors.unknown") }, true);
  }
}

export function buildHandler(): (request: Request) => Promise<Response> {
  return createMcpHandler(
    (server) => {
      // Nexus resends a command until it hears back: each write answers its `nexus/commandId` once.
      answerCommandsOnce(server, {
        schema: "nodex",
        hold: (ctx, fn) => {
          const owner = ownerOf(ctx);
          if (owner === null) return Promise.resolve(reply({ error: say("mcp.errors.unauthorized") }, true));
          return actAsKeyOwner(owner, () => withHeldDb((tx) => fn((statement) => tx.execute(statement))));
        },
        refuse: (why) => reply({ error: say(`mcp.errors.command.${why}`), code: why }, true),
        wrote: (result) => overAnswers.has(result),
      });
      for (const name of Object.keys(tools) as ToolName[]) {
        const spec = tools[name];
        const handle = handlers[name] as (input: unknown) => Promise<Answer>;
        server.registerTool(name, { title: titleOf(name), description: descriptionOf(name), inputSchema: spec.input as z.ZodObject, annotations: spec.annotations }, (input: unknown, ctx: ServerContext) =>
          run(ctx, name, () => handle(input)),
        );
      }
    },
    {
      serverInfo: { name: "nodex", version: pkg.version },
      // The tool list never changes while a server lives. Advertising that it might makes Claude hold a
      // `subscriptions/listen` request open until the function's timeout.
      capabilities: { tools: { listChanged: false } },
      instructions: say("mcp.instructions"),
    },
  );
}
