import assert from "node:assert/strict";
import { test } from "node:test";

import { agoUnit, isJustNow } from "./ago";

const now = new Date("2026-11-28T12:00:00Z");
const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);
const day = 86_400;

test("the largest unit that is at least one", () => {
  assert.equal(agoUnit(before(5 * 60), now), "minute");
  assert.equal(agoUnit(before(3 * 3600 + 120), now), "hour");
  assert.equal(agoUnit(before(2 * day), now), "day");
  assert.equal(agoUnit(before(45 * day), now), "month");
});

test("360 to 364 days is already a year", () => {
  assert.equal(agoUnit(before(359 * day), now), "month");
  assert.equal(agoUnit(before(360 * day), now), "year");
  assert.equal(agoUnit(before(364 * day), now), "year");
});

test("a moment ago, or a clock a little ahead, stays in minutes", () => {
  assert.equal(agoUnit(before(20), now), "minute");
  assert.equal(agoUnit(before(-90), now), "minute");
});

test("under a minute is just now", () => {
  assert.equal(isJustNow(before(0), now), true);
  assert.equal(isJustNow(before(59), now), true);
  assert.equal(isJustNow(before(60), now), false);
});
