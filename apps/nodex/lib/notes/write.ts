import "server-only";

import { sql } from "drizzle-orm";

import { withNodexDb } from "@/lib/session";
import { setTask } from "./body";
import { replacesLine } from "./replaces";
import { answer, refusalOf, type Row, type Source, type WriteResult } from "./results";

export type { NoteState, Refusal, Source, WriteResult } from "./results";

// The web's writes, and the MCP's with `from` set to `claude`. No React, no request: a person's session and nothing else.

// One function call, one settle, one round trip.
async function call(run: (tx: Parameters<Parameters<typeof withNodexDb>[0]>[0]) => Promise<Row[]>): Promise<WriteResult> {
  try {
    return answer((await withNodexDb(run))[0]);
  } catch (error) {
    return refusalOf(error);
  }
}

/** Creates a note (`id` null) or replaces one whole under the version it was edited from (RC-07, RC-09). */
export const saveNote = (input: { id: string | null; baseVersion: number | null; title: string; folder: string; body: string }, from: Source = "web") =>
  call((tx) => tx.execute<Row>(sql`select * from nodex.save_note(${input.id}, ${input.baseVersion}, ${input.title}, ${input.folder}, ${input.body}, ${from})`));

/**
 * RC-83: one task box of a note ticked or unticked. The body is read and written in one settle, so the only text that
 * changes is that box; `tick_note` folds ticks under a minute apart into one version.
 */
export const tickTask = (input: { id: string; baseVersion: number; line: number; done: boolean }, from: Source = "web") =>
  call(async (tx) => {
    const [row] = await tx.execute<{ body: string }>(sql`select k.body from nodex.notes k where k.id = ${input.id} and k.deleted_at is null`);
    if (!row) throw new Error("note_not_found");
    const body = setTask(row.body, input.line, input.done);
    if (body === null) throw new Error("note_not_found");
    return tx.execute<Row>(sql`select * from nodex.tick_note(${input.id}, ${input.baseVersion}, ${body}, ${from})`);
  });

/** RC-06: rewrites the links to the note in the same transaction; `changed` says how many notes it touched. */
export const renameNote = (input: { id: string; baseVersion: number; title: string }, from: Source = "web") =>
  call((tx) => tx.execute<Row>(sql`select * from nodex.rename_note(${input.id}, ${input.baseVersion}, ${input.title}, ${from})`));

export const trashNote = (id: string) => call((tx) => tx.execute<Row>(sql`select * from nodex.trash_note(${id})`));
export const restoreNote = (id: string) => call((tx) => tx.execute<Row>(sql`select * from nodex.restore_note(${id})`));
export const purgeNote = (id: string) => call((tx) => tx.execute<Row>(sql`select * from nodex.purge_note(${id})`));

/**
 * RC-07: a version's folder and body saved as a new version of the note, under its current title: a rename is not
 * a restore, and `save_note` would refuse the old title. The read and the save share one settle.
 */
export const restoreVersion = (input: { id: string; version: number }, from: Source = "web") =>
  call(async (tx) => {
    const [target] = await tx.execute<{ folder: string; body: string; title: string; current: number }>(
      sql`select v.folder, v.body, k.title, k.version as current
            from nodex.note_versions v join nodex.notes k on k.id = v.note_id and k.deleted_at is null
           where v.note_id = ${input.id} and v.version = ${input.version}`,
    );
    if (!target) throw new Error("note_not_found");
    return tx.execute<Row>(sql`select * from nodex.save_note(${input.id}, ${target.current}, ${target.title}, ${target.folder}, ${target.body}, ${from})`);
  });

/** RC-22: replaces one exact passage; `no_match` and `many_matches` write nothing and say the count in `changed`. */
export const editNote = (input: { id: string; passage: string; replacement: string }, from: Source = "web") =>
  call((tx) => tx.execute<Row>(sql`select * from nodex.replace_once(${input.id}, ${input.passage}, ${input.replacement}, ${from})`));

/** RC-12: one line at the end of the note titled `title`, created by the first one. */
export const appendToNote = (input: { title: string; line: string; folder: string }, from: Source = "web") =>
  call((tx) => tx.execute<Row>(sql`select * from nodex.append_to_note(${input.title}, ${input.line}, ${from}, ${input.folder})`));

/**
 * RC-56: «Esta la reemplaza»: the line «Reemplaza a: [[Y]]» added to the note by the same append every line goes through.
 * The two titles are read and the line written in one settle.
 */
export const replaceByHint = (input: { id: string; otherId: string }, from: Source = "web") =>
  call(async (tx) => {
    const titles = await tx.execute<{ id: string; title: string }>(sql`select k.id, k.title from nodex.notes k where k.id in (${input.id}, ${input.otherId}) and k.deleted_at is null`);
    const note = titles.find((row) => row.id === input.id);
    const other = titles.find((row) => row.id === input.otherId);
    if (!note || !other) throw new Error("note_not_found");
    return tx.execute<Row>(sql`select * from nodex.append_to_note(${note.title}, ${replacesLine(other.title)}, ${from}, '')`);
  });

/** RC-56: «No tienen que ver»: the pair is never offered again, from either note. */
export async function dismissHint(input: { id: string; otherId: string }): Promise<{ ok: true } | { ok: false; reason: "note_not_found" | "failed" }> {
  try {
    await withNodexDb((tx) => tx.execute(sql`select nodex.dismiss_hint(${input.id}, ${input.otherId})`));
    return { ok: true };
  } catch (error) {
    const refused = refusalOf(error);
    return { ok: false, reason: !refused.ok && refused.reason === "note_not_found" ? "note_not_found" : "failed" };
  }
}
