import type { ToolAnnotations } from "@modelcontextprotocol/server";
import { z } from "zod";

import { normaliseHeadword } from "@/lib/dictionary/format";
import { clampForRecord } from "@/lib/log/record-text";
import { cutTranslation, joinTranslations } from "@/lib/log/translation-line";
import { LOOKUP_SCHEMA } from "@/lib/log/types";
import { PHRASE_MAX_TOKENS, PHRASE_MIN_TOKENS } from "@/lib/query/classify";
import { GRADES, rate, type ReviewCard, type ReviewGrade } from "@/lib/review/schedule";
import type { SyncRow } from "@/lib/sync/protocol";
import type { ReviewWireEntry } from "@/lib/sync/review-protocol";

import mcp from "../../messages/mcp.json";

// RL-100 and RL-101: the tools of `/mcp`, one table. None deletes a row; the record only gains rows (RL-70), and a
// grade replaces a card's version as a review on a device would (RL-93).

const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
// Each call adds a search to the record; a repeat adds another, as a second lookup in the app would.
const ADD: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

// A grade is a review: answered twice, the word moves twice. Nexus sends it once, by its `nexus/commandId`.
const GRADE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const params = mcp.params;

export const DUE_LIMIT_MAX = 20;

const text = (max: number) => z.string().trim().min(1).max(max);
// The box's own spelling of what was typed: whitespace collapsed, case kept.
const collapsed = (value: string) => value.replace(/\s+/g, " ");
const tokens = (value: string) => collapsed(value).split(" ").length;
// Something the dictionary's normalisation keeps: not punctuation alone.
const WORD_MAX_TOKENS = 5;
const hasLetters = (value: string) => normaliseHeadword(value) !== "";

const saveWordInput = z
  .object({
    // An expression of the dictionary («look forward to»), never a sentence: a sentence goes in `sentence`.
    word: text(100).refine((value) => hasLetters(value) && tokens(value) <= WORD_MAX_TOKENS).describe(params.word),
    translations: z.array(text(120)).min(1).max(10).describe(params.translations),
    definition: text(500).optional().describe(params.definition),
    sentence: text(500)
      .refine((value) => hasLetters(value) && tokens(value) >= PHRASE_MIN_TOKENS && tokens(value) <= PHRASE_MAX_TOKENS)
      .optional()
      .describe(params.sentence),
    sentenceTranslation: text(500).optional().describe(params.sentenceTranslation),
  })
  // A phrase is recorded answered or not at all: the copy never holds a pending row (RL-76).
  .refine((input) => (input.sentence === undefined) === (input.sentenceTranslation === undefined), {
    path: ["sentenceTranslation"],
  });

export const tools = {
  search_words: {
    annotations: READ,
    input: z.object({
      query: text(100).optional().describe(params.query),
      limit: z.number().int().min(1).max(100).optional().describe(params.limit),
    }),
  },
  get_word: { annotations: READ, input: z.object({ word: text(100).describe(params.word) }) },
  save_word: { annotations: ADD, input: saveWordInput },
  due_words: {
    annotations: READ,
    input: z.object({ limit: z.number().int().min(1).max(DUE_LIMIT_MAX).optional().describe(params.dueLimit) }),
  },
  grade_word: {
    annotations: GRADE,
    input: z.object({ word: text(100).describe(params.dueWord), grade: z.enum(GRADES).describe(params.grade) }),
  },
};

export type ToolName = keyof typeof tools;
export type SaveWordInput = z.infer<typeof saveWordInput>;

/**
 * The rows a save adds, as the device that recorded them would send them: the word as a network answer
 * (`unlisted`, RL-90: its translations and definition travel with it) and, when given, the sentence it came
 * in as a phrase the reader translated, which the app then draws under the word as one of its phrases.
 */
export function savedRows(input: SaveWordInput, deviceId: string, firstLocalId: number, at: number): SyncRow[] {
  const shared = { deviceId, at, rule: null, senses: 0, dictionaryReady: false, recordSchema: LOOKUP_SCHEMA, exampleEn: null, exampleEs: null };
  const word = collapsed(input.word);
  const normalised = normaliseHeadword(word);
  const rows: SyncRow[] = [
    {
      ...shared,
      localId: firstLocalId,
      text: word,
      normalised,
      kind: "word",
      outcome: "unlisted",
      headword: normalised,
      translation: joinTranslations(input.translations.map(collapsed)),
      origin: null,
      definition: input.definition === undefined ? null : clampForRecord(input.definition),
    },
  ];
  if (input.sentence !== undefined && input.sentenceTranslation !== undefined) {
    const sentence = collapsed(input.sentence);
    rows.push({
      ...shared,
      localId: firstLocalId + 1,
      text: sentence,
      normalised: normaliseHeadword(sentence),
      kind: "phrase",
      outcome: "translated",
      headword: null,
      translation: cutTranslation(collapsed(input.sentenceTranslation)),
      origin: "network",
      definition: null,
    });
  }
  return rows;
}

type WireCard = NonNullable<ReviewWireEntry["card"]>;

/**
 * RL-101: a word's card after one grade, through the review's own scheduler (`rate`), as the copy stores it. The
 * version's moment is the review's, so the device that reviewed it last and this grade order as two devices would.
 */
export function gradedCard(key: string, card: WireCard, grade: ReviewGrade, now: number): { at: number; card: WireCard } {
  const { key: _key, ...next }: ReviewCard = rate(key, { key, ...card }, grade, now);
  void _key;
  return { at: now, card: next };
}
