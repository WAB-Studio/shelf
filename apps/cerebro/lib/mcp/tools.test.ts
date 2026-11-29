import assert from "node:assert/strict";
import { test } from "node:test";

import { ANSWER_LIMIT, failureText, fitting, occurrences, pageOf, PAGE_SIZE, renderAnswer } from "./shape";
import { descriptionOf, titleOf, tools, type ToolName } from "./tools";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";

const names = Object.keys(tools) as ToolName[];

test("the table holds the seven tools and none that deletes, renames, exports or touches a key", () => {
  assert.deepEqual([...names].sort(), ["append_diary", "edit_note", "list_backlinks", "read_index", "read_note", "search_notes", "write_note"]);
  assert.ok(names.every((name) => !/delete|trash|purge|restore|rename|export|key/.test(name)));
});

test("every tool has a Spanish title and a description, and read_index says when to call it", () => {
  for (const name of names) {
    assert.ok(titleOf(name).length > 0, name);
    assert.ok(descriptionOf(name).length > 20, name);
  }
  assert.match(descriptionOf("read_index"), /al empezar una conversación/);
});

test("annotations follow RC-25 and none is open-world", () => {
  for (const name of ["read_index", "search_notes", "read_note", "list_backlinks"] as const) assert.equal(tools[name].annotations.readOnlyHint, true, name);
  for (const name of ["write_note", "edit_note"] as const) {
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
  assert.equal(renderAnswer({ a: 1 }), '{"a":1}');
  const text = renderAnswer({ body: "x".repeat(ANSWER_LIMIT) });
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
