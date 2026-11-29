import assert from "node:assert/strict";
import { test } from "node:test";

import { answer, refusalOf, type Row } from "./results";

const row = (status: string, extra: Partial<Row> = {}): Row => ({
  status,
  id: "n1",
  version: 4,
  title: "Perfil",
  folder: "Personal",
  body: "texto",
  saved_at: "2026-11-28T10:00:00Z",
  saved_from: "claude",
  changed: null,
  other_id: null,
  ...extra,
});

test("a saved row answers the note", () => {
  const result = answer(row("saved"));
  assert.ok(result.ok);
  assert.equal(result.ok && result.note.version, 4);
  assert.equal(result.ok && result.note.savedAt.toISOString(), "2026-11-28T10:00:00.000Z");
});

test("a rename answers how many notes it changed", () => {
  const result = answer(row("renamed", { changed: 3 }));
  assert.ok(result.ok && result.changed === 3);
});

test("a conflict answers the current version and writes nothing", () => {
  const result = answer(row("conflict", { version: 9, body: "la de ahora" }));
  assert.ok(!result.ok && result.reason === "conflict");
  assert.equal(!result.ok && result.reason === "conflict" && result.current.body, "la de ahora");
});

test("a restore that finds its title taken names the note that took it", () => {
  const result = answer(row("title_taken", { other_id: "n2" }));
  assert.deepEqual(result, { ok: false, reason: "title_taken", otherId: "n2", detail: null });
});

test("each code the functions raise maps to its refusal, through Drizzle's wrapper", () => {
  for (const code of ["title_changed", "body_too_long", "secret_refused", "note_not_found", "note_trashed", "note_not_in_trash"]) {
    const wrapped = { message: "Failed query", cause: { message: code, detail: "body line 2: card_number" } };
    assert.deepEqual(refusalOf(wrapped), { ok: false, reason: code, otherId: null, detail: "body line 2: card_number" });
  }
});

test("a taken title and a failed check map without the code", () => {
  assert.equal(refusalOf({ cause: { code: "23505", constraint_name: "notes_owner_title_unique" } }).ok, false);
  assert.equal((refusalOf({ code: "23505", constraint_name: "notes_owner_title_unique" }) as { reason: string }).reason, "title_taken");
  assert.equal((refusalOf({ code: "23514", constraint_name: "notes_body_length" }) as { reason: string }).reason, "body_too_long");
  assert.equal((refusalOf({ code: "23514", constraint_name: "notes_title_shape" }) as { reason: string }).reason, "invalid");
});

test("anything else is a plain failure", () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal((refusalOf(new Error("boom")) as { reason: string }).reason, "failed");
  } finally {
    console.error = quiet;
  }
});
