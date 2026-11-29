import assert from "node:assert/strict";
import { test } from "node:test";

import { ago } from "./ago";

const now = new Date("2026-11-28T12:00:00Z");
const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);

test("the largest unit that is at least one", () => {
  assert.equal(ago(before(5 * 60), now), "hace 5 minutos");
  assert.equal(ago(before(3 * 3600 + 120), now), "hace 3 horas");
  assert.equal(ago(before(2 * 86_400), now), "hace 2 días");
  assert.equal(ago(before(400 * 86_400), now), "hace 1 año");
});

test("a moment ago, or a clock a little ahead, never reads as the future", () => {
  assert.equal(ago(before(20), now), "hace 0 minutos");
  assert.equal(ago(before(-90), now), "hace 0 minutos");
});
