import assert from "node:assert/strict";
import { test } from "node:test";

import { ANSWER_LIMIT, dbFacts, failureText, fitting, groupIndex, missingNote, occurrences, pageOf, PAGE_SIZE, renderAnswer, say } from "./shape";
import { parseNoteFilterStrict } from "@/lib/notes/params";
import { replacedBrief, vigenciaBrief } from "@/lib/notes/vigencia";
import { descriptionOf, titleOf, tools, type ToolName } from "./tools";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";

const names = Object.keys(tools) as ToolName[];

test("the table holds the ten tools and none that deletes, exports or touches a key", () => {
  assert.deepEqual([...names].sort(), ["append_diary", "edit_note", "list_backlinks", "read_index", "read_note", "read_secret", "rename_note", "save_secret", "search_notes", "write_note"]);
  assert.ok(names.every((name) => !/delete|trash|purge|restore|export|key/.test(name)));
});

test("rename_note names the note, its new title and the version read, and overwrites", () => {
  const input = tools.rename_note.input;
  assert.equal(input.safeParse({ note: "Cerebro (app)", title: "Nodex (app)", baseVersion: 4 }).success, true);
  assert.equal(input.safeParse({ note: "Cerebro (app)", title: "Nodex (app)" }).success, false);
  assert.equal(tools.rename_note.annotations.destructiveHint, true);
});

test("save_secret overwrites and read_secret only reads; both name the note and the label", () => {
  assert.equal(tools.save_secret.input.safeParse({ note: "Wi-Fi", label: "Clave", value: "x" }).success, true);
  assert.equal(tools.save_secret.input.safeParse({ note: "Wi-Fi", label: "Clave" }).success, false);
  assert.equal(tools.save_secret.annotations.destructiveHint, true);
  assert.equal(tools.read_secret.input.safeParse({ note: "Wi-Fi", label: "Clave" }).success, true);
  assert.equal(tools.read_secret.annotations.readOnlyHint, true);
});

test("the instructions send passwords through save_secret and keep cards and accounts out", () => {
  const text = say("mcp.instructions");
  assert.match(text, /save_secret/);
  assert.match(text, /read_secret/);
  assert.match(text, /nunca en el texto de una nota/);
});

test("every tool has a Spanish title and a description, and read_index says when to call it", () => {
  for (const name of names) {
    assert.ok(titleOf(name).length > 0, name);
    assert.ok(descriptionOf(name).length > 20, name);
  }
  assert.match(descriptionOf("read_index"), /al empezar una conversación/);
});

test("annotations follow RC-42 and none is open-world", () => {
  for (const name of ["read_index", "search_notes", "read_note", "list_backlinks", "read_secret"] as const) assert.equal(tools[name].annotations.readOnlyHint, true, name);
  for (const name of ["write_note", "edit_note", "rename_note", "save_secret"] as const) {
    assert.equal(tools[name].annotations.readOnlyHint, false);
    assert.equal(tools[name].annotations.destructiveHint, true);
  }
  assert.equal(tools.append_diary.annotations.readOnlyHint, false);
  assert.equal(tools.append_diary.annotations.destructiveHint, false);
  assert.ok(names.every((name) => tools[name].annotations.openWorldHint === false));
});

test("a body under a page is one page; a longer one pages with nextOffset until the end", () => {
  assert.deepEqual(pageOf("hola", 0), { text: "hola", offset: 0, truncated: false, nextOffset: null });
  const body = "a".repeat(PAGE_SIZE * 2 + 5);
  const first = pageOf(body, 0);
  assert.equal(first.text.length, PAGE_SIZE);
  assert.equal(first.truncated, true);
  assert.equal(first.nextOffset, PAGE_SIZE);
  const last = pageOf(body, PAGE_SIZE * 2);
  assert.deepEqual([last.text.length, last.truncated, last.nextOffset], [5, false, null]);
  assert.equal(pageOf(body, body.length + 10).text, "");
});

test("a page never splits a surrogate pair and its escaped form stays under 40 000", () => {
  const emoji = "a" + "😀".repeat(PAGE_SIZE);
  const page = pageOf(emoji, 0);
  assert.ok(page.text.codePointAt(page.text.length - 2) === 0x1f600);
  assert.equal(pageOf(emoji, page.nextOffset!).text.startsWith("😀"), true);
  const quotes = pageOf('"'.repeat(PAGE_SIZE * 2), 0);
  assert.ok(JSON.stringify(quotes.text).length <= 40_000);
  assert.equal(quotes.truncated, true);
});

test("a list is cut to its budget and says it was", () => {
  const items = Array.from({ length: 100 }, (_, index) => ({ index, pad: "x".repeat(100) }));
  const all = fitting(items, 1_000_000);
  assert.deepEqual([all.items.length, all.cut], [100, false]);
  const some = fitting(items, 1_000);
  assert.equal(some.cut, true);
  assert.ok(some.items.length > 0 && JSON.stringify(some.items).length <= 1_000);
});

test("an answer over 60 000 characters is replaced by a sentence that says so", () => {
  assert.deepEqual(renderAnswer({ a: 1 }), { text: '{"a":1}', over: false });
  const { text, over } = renderAnswer({ body: "x".repeat(ANSWER_LIMIT) });
  assert.equal(over, true);
  assert.ok(text.length < 200);
  assert.match(text, /60 000/);
});

test("a passage's occurrences count overlapping ones, as the database does", () => {
  assert.equal(occurrences("aaa", "aa"), 2);
  assert.equal(occurrences("abc", "d"), 0);
  assert.equal(occurrences("uno dos uno", "uno"), 2);
});

test("a secret's refusal names the line and the kind and never the value", () => {
  const parsed = newNoteSchema.safeParse({ title: "Banco", folder: "", body: "hola\nPIN: 987654" });
  assert.equal(parsed.success, false);
  const text = failureText(failureOf(parsed.error!));
  assert.match(text, /línea 2/);
  assert.match(text, /contraseña/);
  assert.doesNotMatch(text, /987654/);

  const card = newNoteSchema.safeParse({ title: "x", folder: "", body: "mi tarjeta 4111 1111 1111 1111" });
  assert.doesNotMatch(failureText(failureOf(card.error!)), /4111/);
});

test("the index groups by folder, root first, newest first inside", () => {
  const entries = [
    { folder: "B", savedAt: "2026-01-01", id: 1 },
    { folder: "", savedAt: "2026-01-01", id: 2 },
    { folder: "B", savedAt: "2026-02-01", id: 3 },
    { folder: "A", savedAt: "2026-01-01", id: 4 },
  ];
  assert.deepEqual(groupIndex(entries, 10_000).items.map((entry) => entry.id), [2, 4, 3, 1]);
});

test("a cut index names the folders it left out and the ones it shortened", () => {
  const entries = [
    ...Array.from({ length: 3 }, (_, index) => ({ folder: "A", savedAt: `2026-01-0${index + 1}`, pad: "x".repeat(50) })),
    { folder: "B", savedAt: "2026-01-01", pad: "x".repeat(50) },
  ];
  const one = JSON.stringify(entries[0]).length + 1;
  const shortened = groupIndex(entries, one * 2 + 2);
  assert.deepEqual([shortened.cut, shortened.omittedFolders, shortened.shortenedFolders], [true, ["B"], ["A"]]);
  const omitted = groupIndex(entries, one * 3 + 2);
  assert.deepEqual([omitted.omittedFolders, omitted.shortenedFolders], [["B"], []]);
});

test("a filter that does not parse is refused by field, not read as everything", () => {
  assert.deepEqual(parseNoteFilterStrict({ folder: "x".repeat(400) }), { invalid: "folder" });
  assert.deepEqual(parseNoteFilterStrict({ tag: "con espacios!" }), { invalid: "tag" });
  assert.deepEqual(parseNoteFilterStrict({ q: " hola ", folder: "A", tag: "#Foo" }), { q: "hola", folder: "A", tag: "foo" });
});

test("a database failure is logged by code, constraint and routine, never its message", () => {
  const error = new Error("select 1 where x = 'hunter'", { cause: { code: "23514", constraint_name: "notes_body_length", routine: "ExecConstraints", detail: "hunter" } });
  assert.equal(dbFacts(error), "code=23514 constraint_name=notes_body_length routine=ExecConstraints");
  assert.equal(dbFacts(new Error("boom")), "");
});

test("the instructions say to trust the current note, ask about related ones, never pick between contradictions and date aged ranges (RC-58)", () => {
  const text = say("mcp.instructions");
  assert.match(text, /replacedBy o current, apóyate en la vigente/);
  assert.match(text, /related, pregunta a la persona/);
  assert.match(text, /Reemplaza a: \[\[Título\]\]/);
  assert.match(text, /no elijas una: pregunta/);
  assert.match(text, /rango de aged .* di su fecha/);
  assert.doesNotMatch(text, /Si un dato tiene más de 90 días/);
});

test("a note that was replaced answers its replacer, its heads and its chain; one that was not answers nothing of the kind (RC-54)", () => {
  const a = { id: "1", title: "A" };
  const b = { id: "2", title: "B" };
  const c = { id: "3", title: "C" };
  assert.deepEqual(vigenciaBrief({ replacedBy: [b], current: [c], chain: [a, b, c] }), { replacedBy: ["B"], current: ["C"], chain: ["A", "B", "C"] });
  assert.deepEqual(vigenciaBrief({ replaces: [a] }), { replaces: ["A"] });
  assert.deepEqual(vigenciaBrief({}), {});
  assert.deepEqual(replacedBrief({ replacedBy: [b], current: [b, c] }), { replacedBy: ["B"], current: ["B", "C"] });
  assert.deepEqual(replacedBrief({ replaces: [a] }), {});
});

test("the index lists the notes a newer one replaced after the others of their folder (RC-54)", () => {
  const entries = [
    { folder: "X", savedAt: "2026-03-01", title: "viejo", replacedBy: ["nuevo"] },
    { folder: "X", savedAt: "2026-01-01", title: "quieto" },
    { folder: "X", savedAt: "2026-02-01", title: "nuevo" },
  ];
  assert.deepEqual(groupIndex(entries, 10_000).items.map((entry) => entry.title), ["nuevo", "quieto", "viejo"]);
});

test("RC-105: a trashed note is refused with its id, title and trashedAt and no text; any other miss is notFound", () => {
  const trashedAt = new Date("2026-12-11T14:02:00.000Z");
  const refusal = missingNote({ id: "6f1c2b0e-8a4d-4c39-9e57-2d1b3a4c5e6f", title: "2026-12-10 Weekly", deletedAt: trashedAt });
  assert.deepEqual(refusal, { error: say("mcp.errors.trashed"), code: "trashed", id: "6f1c2b0e-8a4d-4c39-9e57-2d1b3a4c5e6f", title: "2026-12-10 Weekly", trashedAt: "2026-12-11T14:02:00.000Z" });
  assert.equal("body" in refusal, false);
  assert.deepEqual(missingNote(null), { error: say("mcp.errors.notFound"), code: "notFound" });
});
