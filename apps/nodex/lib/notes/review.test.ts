import assert from "node:assert/strict";
import { test } from "node:test";

import { isDiaryFolder } from "./diary";
import { chooseReview, isStateTitle, reviewKey, staleLines, type ReviewItem } from "./review";

const now = new Date("2026-12-09T12:00:00Z");
const at = (iso: string) => new Date(iso);

test("a title that names a state is found whatever its case and accents", () => {
  for (const title of ["Pendientes", "estado del proyecto", "Plan de viaje", "DECISIONES", "Pendientes de Wilson"]) assert.equal(isStateTitle(title), true, title);
  for (const title of ["Planta", "Estados Unidos", "Recetas", "Diario"]) assert.equal(isStateTitle(title), false, title);
});

test("the diary and its subfolders are left out", () => {
  assert.equal(isDiaryFolder("Diario"), true);
  assert.equal(isDiaryFolder("Diario/2026"), true);
  assert.equal(isDiaryFolder("Diarios"), false);
  assert.equal(isDiaryFolder(""), false);
});

test("the review keeps the newest-touched ten", () => {
  const items: ReviewItem[] = Array.from({ length: 14 }, (_, index) => ({ kind: "pending", noteId: `n${index}`, title: `N${index}`, folder: "", targets: ["x"], touched: at(`2026-11-${String(index + 1).padStart(2, "0")}T00:00:00Z`) }));
  const chosen = chooseReview(items);
  assert.equal(chosen.length, 10);
  assert.equal(chosen[0].kind === "pending" && chosen[0].noteId, "n13");
  assert.equal(chosen[9].kind === "pending" && chosen[9].noteId, "n4");
});

test("a state note counts the lines nobody touched for 90 days", () => {
  const old = at("2026-01-10T00:00:00Z");
  const recent = at("2026-12-01T00:00:00Z");
  const found = staleLines("- vieja\n- otra vieja\n- nueva", [{ body: "- vieja\n- otra vieja", savedAt: old }, { body: "- vieja\n- otra vieja\n- nueva", savedAt: recent }], now);
  assert.deepEqual(found, { lines: 2, since: "2026-01-10" });
  assert.equal(staleLines("- nueva", [{ body: "- nueva", savedAt: recent }], now), null);
});

test("each item has a key of its own", () => {
  const hint: ReviewItem = { kind: "hint", noteId: "a", title: "A", otherId: "b", otherTitle: "B", touched: now };
  const pending: ReviewItem = { kind: "pending", noteId: "a", title: "A", folder: "", targets: [], touched: now };
  assert.notEqual(reviewKey(hint), reviewKey(pending));
});
