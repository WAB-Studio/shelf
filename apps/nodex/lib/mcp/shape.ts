import { createTranslator } from "next-intl";

import { failureMessage } from "@/lib/notes/problems";
import { causes } from "@/lib/notes/results";
import type { NoteFailure } from "@/lib/notes/schema";

import es from "../../messages/es.json";

// The shapes an answer takes, free of the session so a test reads them.

export const ANSWER_LIMIT = 60_000;
export const PAGE_SIZE = 20_000;
// A page's text as JSON: escapes can double its length, and the rest of the answer needs the room that is left.
const PAGE_ESCAPED_LIMIT = 40_000;

// A tool answers outside a request, where next-intl's request config does not run.
const t = createTranslator({ locale: "es", messages: { mcp: es.mcp, problems: es.problems, review: es.review, secrets: es.secrets, today: es.today } });
export const say = (key: string, values?: Record<string, string | number>): string => t(key as never, values as never);

export type Page = { text: string; offset: number; truncated: boolean; nextOffset: number | null };

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

/** RC-20: the next 20 000 characters of `body` from `offset`; never half of a character, never an escaped page over 40 000. */
export function pageOf(body: string, offset: number): Page {
  const start = Math.min(offset, body.length);
  const stop = (to: number) => (to < body.length && isHighSurrogate(body.charCodeAt(to - 1)) ? to - 1 : to);
  let end = stop(Math.min(body.length, start + PAGE_SIZE));
  while (end - start > 1 && JSON.stringify(body.slice(start, end)).length > PAGE_ESCAPED_LIMIT) end = stop(start + Math.floor((end - start) / 2));
  const truncated = end < body.length;
  return { text: body.slice(start, end), offset: start, truncated, nextOffset: truncated ? end : null };
}

/** RNC-03: the leading items whose JSON fits `budget` characters, and whether any was left out. */
export function fitting<T>(items: T[], budget: number): { items: T[]; cut: boolean } {
  let used = 2;
  let count = 0;
  for (const item of items) {
    used += JSON.stringify(item).length + 1;
    if (used > budget) break;
    count++;
  }
  return { items: items.slice(0, count), cut: count < items.length };
}

/** RC-22: overlapping occurrences count, as `nodex.replace_once` counts them: «aa» occurs twice in «aaa». */
export function occurrences(body: string, passage: string): number {
  let count = 0;
  for (let at = body.indexOf(passage); at !== -1; at = body.indexOf(passage, at + 1)) count++;
  return count;
}

/** RC-26: why a save was refused, in Spanish; the line and the kind, never the value. */
export const failureText = (found: NoteFailure): string => failureMessage((key, values) => say(`problems.${key}`, values), found);

/** What the answer to a write that did not go through says, from the refusal's code. */
export const refusalText = (reason: string): string => say(`problems.${reason}`);

/** The text of a result: JSON, never over 60 000 characters (RNC-03). */
export function renderAnswer(value: unknown): { text: string; over: boolean } {
  const text = JSON.stringify(value);
  return text.length <= ANSWER_LIMIT ? { text, over: false } : { text: JSON.stringify({ error: say("mcp.answers.tooLarge") }), over: true };
}

/** RC-14: the index grouped by folder (the root first), newest first inside each, the notes a newer one replaced after the rest (RC-54); a cut says which folders it left out or shortened. */
export function groupIndex<T extends { folder: string; savedAt: string; replacedBy?: unknown }>(entries: T[], budget: number) {
  const stale = (entry: T) => (entry.replacedBy ? 1 : 0);
  const sorted = [...entries].sort((a, b) =>
    a.folder === b.folder ? stale(a) - stale(b) || (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0) : a.folder < b.folder ? -1 : 1,
  );
  const { items, cut } = fitting(sorted, budget);
  const kept = new Set(items.map((entry) => entry.folder));
  const omitted = new Set<string>();
  const shortened = new Set<string>();
  for (const { folder } of sorted.slice(items.length)) (kept.has(folder) ? shortened : omitted).add(folder);
  return { items, cut, omittedFolders: [...omitted], shortenedFolders: [...shortened] };
}

/** The Postgres facts of a failure, never its message or values: the code, the constraint and the routine. */
export function dbFacts(error: unknown): string {
  const facts: string[] = [];
  for (const cause of causes(error)) {
    for (const key of ["code", "constraint_name", "routine"] as const) {
      if (typeof cause[key] === "string" && !facts.some((fact) => fact.startsWith(`${key}=`))) facts.push(`${key}=${cause[key]}`);
    }
  }
  return facts.join(" ");
}

/**
 * RC-105: the refusal for a note a tool could not open. A trashed note of the caller is named by id, title and when it
 * went to «Papelera», never its text (RC-08 keeps it out of everything else); any other miss is `notFound`.
 */
export function missingNote(trashed: { id: string; title: string; deletedAt: Date } | null): { error: string; code: "trashed" | "notFound"; id?: string; title?: string; trashedAt?: string } {
  return trashed
    ? { error: say("mcp.errors.trashed"), code: "trashed", id: trashed.id, title: trashed.title, trashedAt: trashed.deletedAt.toISOString() }
    : { error: say("mcp.errors.notFound"), code: "notFound" };
}
