import assert from "node:assert/strict";
import { test } from "node:test";

import { bogotaNow, diaryEntrySchema, diaryLine, parseDiaryEntry } from "./diary";

test("Bogotá's day and time, UTC-5 all year", () => {
  assert.deepEqual(bogotaNow(new Date("2026-11-28T15:07:00Z")), { date: "2026-11-28", time: "10:07" });
});

test("a late evening in Bogotá is already tomorrow in UTC, and stays today", () => {
  assert.deepEqual(bogotaNow(new Date("2026-11-29T03:59:00Z")), { date: "2026-11-28", time: "22:59" });
});

test("midnight in Bogotá is 00:00 of the new day", () => {
  assert.deepEqual(bogotaNow(new Date("2026-11-29T05:00:00Z")), { date: "2026-11-29", time: "00:00" });
});

test("an entry is one trimmed line", () => {
  assert.equal(diaryEntrySchema.parse("  llamé a [[Ana]]  "), "llamé a [[Ana]]");
  assert.equal(diaryEntrySchema.safeParse("   ").success, false);
  assert.equal(diaryEntrySchema.safeParse("uno\ndos").success, false);
});

test("the line is a bullet with its time", () => {
  assert.equal(diaryLine("10:07", "café"), "- 10:07 café");
});

test("an empty, a too long and a broken entry each say why", () => {
  assert.equal(parseDiaryEntry("   ").error, "entryEmpty");
  assert.equal(parseDiaryEntry("x".repeat(2001)).error, "entryTooLong");
  assert.equal(parseDiaryEntry("uno\ndos").error, "entryInvalid");
  assert.equal(parseDiaryEntry(" ok ").line, "ok");
});
