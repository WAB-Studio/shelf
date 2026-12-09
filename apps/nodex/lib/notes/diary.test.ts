import assert from "node:assert/strict";
import { test } from "node:test";

import { bogotaNow, dayUpTo, diaryEntrySchema, diaryLine, parseDay, parseDiaryEntry, shiftDay } from "./diary";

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
  assert.equal(diaryLine(null, "café"), "- café");
});

test("an empty, a too long and a broken entry each say why", () => {
  assert.equal(parseDiaryEntry("   ").error, "entryEmpty");
  assert.equal(parseDiaryEntry("x".repeat(2001)).error, "entryTooLong");
  assert.equal(parseDiaryEntry("uno\ndos").error, "entryInvalid");
  assert.equal(parseDiaryEntry(" ok ").line, "ok");
});

test("a day is asked for as a real civil day no later than today, and today otherwise", () => {
  const today = "2026-12-09";
  assert.equal(parseDay("2026-12-05", today), "2026-12-05");
  assert.equal(parseDay(["2026-12-05", "2026-12-01"], today), "2026-12-05");
  assert.equal(parseDay("2026-12-09", today), "2026-12-09");
  for (const bad of [undefined, "", "ayer", "2026-13-01", "2026-02-30", "2026-12-10", "2026-12-11", "2026-1-5", "2026-12-05x"]) assert.equal(parseDay(bad, today), today, String(bad));
});

test("a day shifts across months and years", () => {
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftDay("2028-03-01", -1), "2028-02-29");
});

test("a diary line is written on today or a past day, never a later one", () => {
  assert.equal(dayUpTo("2026-12-08", "2026-12-09"), "2026-12-08");
  assert.equal(dayUpTo("2026-12-09", "2026-12-09"), "2026-12-09");
  for (const bad of [undefined, "2026-12-10", "2026-02-30", "hoy"]) assert.equal(dayUpTo(bad, "2026-12-09"), null, String(bad));
});
