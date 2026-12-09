"use server";

import { revalidatePath } from "next/cache";

import { renameNote, restoreNote, purgeNote, restoreVersion, saveNote, tickTask, trashNote, type NoteState, type Refusal } from "@/lib/notes/write";
import { failureOf, idSchema, newNoteSchema, renameSchema, saveSchema, tickSchema, versionSchema, type NoteFailure } from "@/lib/notes/schema";

// What a screen needs of a note to carry on: the version to edit from next.
export type Saved = { id: string; version: number; savedAt: string };
export type Current = { title: string; folder: string; body: string; version: number; savedAt: string; savedFrom: "web" | "claude" };

export type NoteOutcome<T = Saved> =
  | { ok: true; value: T }
  | { ok: false; reason: "invalid"; failure: NoteFailure }
  | { ok: false; reason: "conflict"; current: Current }
  | { ok: false; reason: Refusal; otherId: string | null; detail: string | null };

type Written = Awaited<ReturnType<typeof saveNote>>;

const saved = (note: NoteState): Saved => ({ id: note.id, version: note.version, savedAt: note.savedAt.toISOString() });

function outcome<T = Saved>(result: Written, value: (result: Extract<Written, { ok: true }>) => T = (done) => saved(done.note) as T): NoteOutcome<T> {
  if (result.ok) {
    // Every screen that shows a note, a list of notes or the map is stale after a write.
    revalidatePath("/", "layout");
    return { ok: true, value: value(result) };
  }
  if (result.reason === "conflict") {
    const { title, folder, body, version, savedAt, savedFrom } = result.current;
    return { ok: false, reason: "conflict", current: { title, folder, body, version, savedAt: savedAt.toISOString(), savedFrom } };
  }
  return result;
}

const invalid = (error: Parameters<typeof failureOf>[0]) => ({ ok: false, reason: "invalid", failure: failureOf(error) }) as const;

// RC-31: the empty note a person starts writing in.
export async function createNote(input: unknown): Promise<NoteOutcome> {
  const parsed = newNoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return outcome(await saveNote({ id: null, baseVersion: null, ...parsed.data }));
}

// RC-09: replaces the whole note under the version it was edited from. A move is a save with another folder.
export async function saveExisting(input: unknown): Promise<NoteOutcome> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return outcome(await saveNote(parsed.data));
}

// RC-83: a task box ticked on the page that shows the note.
export async function tick(input: unknown): Promise<NoteOutcome> {
  const parsed = tickSchema.safeParse(input);
  return parsed.success ? outcome(await tickTask(parsed.data)) : invalid(parsed.error);
}

// RC-06: the value is how many other notes had their links rewritten.
export async function rename(input: unknown): Promise<NoteOutcome<{ changed: number; version: number }>> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return outcome(await renameNote(parsed.data), (done) => ({ changed: done.changed ?? 0, version: done.note.version }));
}

export async function trash(id: unknown): Promise<NoteOutcome> {
  const parsed = idSchema.safeParse(id);
  return parsed.success ? outcome(await trashNote(parsed.data)) : { ok: false, reason: "note_not_found", otherId: null, detail: null };
}

// RC-08: a title taken meanwhile refuses and names the note that took it (`otherId`).
export async function restore(id: unknown): Promise<NoteOutcome> {
  const parsed = idSchema.safeParse(id);
  return parsed.success ? outcome(await restoreNote(parsed.data)) : { ok: false, reason: "note_not_found", otherId: null, detail: null };
}

export async function purge(id: unknown): Promise<NoteOutcome> {
  const parsed = idSchema.safeParse(id);
  return parsed.success ? outcome(await purgeNote(parsed.data)) : { ok: false, reason: "note_not_in_trash", otherId: null, detail: null };
}

// RC-07: restoring a version saves it as a new one.
export async function restoreFromHistory(input: unknown): Promise<NoteOutcome> {
  const parsed = versionSchema.safeParse(input);
  return parsed.success ? outcome(await restoreVersion(parsed.data)) : { ok: false, reason: "note_not_found", otherId: null, detail: null };
}
