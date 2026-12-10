import assert from "node:assert/strict";
import { test } from "node:test";

import { syncRowSchema } from "@/lib/sync/protocol";

import { rate } from "@/lib/review/schedule";
import { reviewCardSchema } from "@/lib/sync/review-protocol";

import { gradedCard, savedRows, tools } from "./tools";

const DEVICE = "33333333-3333-4333-8333-333333333333";
const save = tools.save_word.input;

test("RL-100: a save is a network-answered word, and its sentence a translated phrase on the next number", () => {
  const input = save.parse({
    word: "  Grudge ",
    translations: ["rencor", "resentimiento"],
    definition: "A persistent feeling of ill will.",
    sentence: "He  held a grudge for years.",
    sentenceTranslation: "Le guardó rencor durante años.",
  });
  const [word, phrase, ...rest] = savedRows(input, DEVICE, 7, 1_700_000_000_000);
  assert.deepEqual(rest, []);
  assert.deepEqual(
    { ...word },
    {
      deviceId: DEVICE,
      localId: 7,
      at: 1_700_000_000_000,
      text: "Grudge",
      normalised: "grudge",
      kind: "word",
      outcome: "unlisted",
      headword: "grudge",
      rule: null,
      senses: 0,
      translation: "rencor, resentimiento",
      dictionaryReady: false,
      origin: null,
      recordSchema: 4,
      definition: "A persistent feeling of ill will.",
      exampleEn: null,
      exampleEs: null,
    },
  );
  assert.equal(phrase.localId, 8);
  assert.equal(phrase.kind, "phrase");
  assert.equal(phrase.outcome, "translated");
  assert.equal(phrase.text, "He held a grudge for years.");
  assert.equal(phrase.translation, "Le guardó rencor durante años.");
  assert.equal(phrase.origin, "network");
  for (const row of [word, phrase]) assert.ok(syncRowSchema.safeParse(row).success, "the copy's own wire admits the row");
});

test("RL-100: a word alone is one row; its translations are cut to what the record keeps", () => {
  const rows = savedRows(save.parse({ word: "set", translations: Array.from({ length: 10 }, (_, i) => `traducción número ${i}`) }), DEVICE, 1, 0);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].translation!.length <= 120);
  assert.equal(rows[0].definition, null);
});

test("RL-100: a sentence without its translation, a one-word sentence and punctuation for a word are refused", () => {
  assert.equal(save.safeParse({ word: "run", translations: ["correr"], sentence: "I run daily." }).success, false);
  assert.equal(save.safeParse({ word: "run", translations: ["correr"], sentence: "Run!", sentenceTranslation: "¡Corre!" }).success, false);
  assert.equal(save.safeParse({ word: "?!", translations: ["x"] }).success, false);
  assert.equal(save.safeParse({ word: "run", translations: [] }).success, false);
});

test("RL-101: a grade schedules the copy's card as the review's own rate does, at the grade's moment", () => {
  const day = 86_400_000;
  const now = 1_700_000_000_000;
  const wire = reviewCardSchema.parse(rate("grudge", null, "good", now - 3 * day, "2023-11-11"));
  for (const grade of ["again", "hard", "good", "easy"] as const) {
    const next = gradedCard("grudge", wire, grade, now);
    const { key, ...expected } = rate("grudge", { key: "grudge", ...wire }, grade, now);
    assert.equal(key, "grudge");
    assert.deepEqual(next, { at: now, card: expected });
    assert.ok(reviewCardSchema.safeParse(next.card).success, "the copy's own wire admits the card");
    assert.equal(next.card.introducedOn, "2023-11-11");
  }
  assert.ok(gradedCard("grudge", wire, "easy", now).card.due > gradedCard("grudge", wire, "again", now).card.due);
  assert.equal(tools.grade_word.input.safeParse({ word: "grudge", grade: "perfect" }).success, false);
});
