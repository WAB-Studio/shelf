import assert from "node:assert/strict";
import { test } from "node:test";

import { agedRanges, lineDates, matchLines, MAX_VERSIONS } from "./blame";

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const iso = (dates: Date[]) => dates.map((date) => date.toISOString().slice(0, 10));

test("lines kept between two versions are matched, inserted ones are new", () => {
  assert.deepEqual(matchLines(["a", "b", "c"], ["a", "x", "b", "c", "y"]), [0, -1, 1, 2, -1]);
  assert.deepEqual(matchLines([], ["a"]), [-1]);
  assert.deepEqual(matchLines(["a", "b"], []), []);
});

test("a line moved or repeated is matched in order, never twice", () => {
  assert.deepEqual(matchLines(["a", "b", "a"], ["a", "a"]), [0, 2]);
});

test("each line keeps the date of the save that wrote it, and a changed line takes the date of the change", () => {
  const dates = lineDates([
    { body: "uno\ndos\ntres", savedAt: at("2026-01-01") },
    { body: "uno\ndos\ntres\ncuatro", savedAt: at("2026-02-01") },
    { body: "uno\nDOS\ntres\ncuatro", savedAt: at("2026-03-01") },
  ]);
  assert.deepEqual(iso(dates), ["2026-01-01", "2026-03-01", "2026-01-01", "2026-02-01"]);
});

test("a single version dates every line at its save, and no history dates none", () => {
  assert.deepEqual(iso(lineDates([{ body: "a\nb", savedAt: at("2026-05-05") }])), ["2026-05-05", "2026-05-05"]);
  assert.deepEqual(lineDates([]), []);
});

test("only the last 200 versions are walked", () => {
  const history = Array.from({ length: MAX_VERSIONS + 5 }, (_, n) => ({ body: `línea\nv${n}`, savedAt: new Date(Date.UTC(2026, 0, 1 + n)) }));
  const dates = lineDates(history);
  assert.equal(dates[0].toISOString().slice(0, 10), "2026-01-06");
});

test("ranges are the lines older than 90 days, merged by date, blank lines skipped", () => {
  const body = "a\nb\n\nc\nd\ne";
  const dates = [at("2026-01-01"), at("2026-01-01"), at("2026-01-01"), at("2026-01-01"), at("2026-02-01"), at("2026-12-01")];
  assert.deepEqual(agedRanges(body, dates, at("2026-12-09")), [
    { from: 1, to: 4, since: "2026-01-01" },
    { from: 5, to: 5, since: "2026-02-01" },
  ]);
});

test("a recent line splits a range and nothing is answered when all lines are recent", () => {
  const dates = [at("2026-01-01"), at("2026-12-01"), at("2026-01-01")];
  assert.deepEqual(agedRanges("a\nb\nc", dates, at("2026-12-09")), [
    { from: 1, to: 1, since: "2026-01-01" },
    { from: 3, to: 3, since: "2026-01-01" },
  ]);
  assert.deepEqual(agedRanges("a", [at("2026-12-01")], at("2026-12-09")), []);
});
