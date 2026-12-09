import type { ToolAnnotations } from "@modelcontextprotocol/server";
import { z } from "zod";

import { normaliseHeadword } from "@/lib/dictionary/format";
import { clampForRecord } from "@/lib/log/record-text";
import { cutTranslation, joinTranslations } from "@/lib/log/translation-line";
import { LOOKUP_SCHEMA } from "@/lib/log/types";
import { PHRASE_MAX_TOKENS, PHRASE_MIN_TOKENS } from "@/lib/query/classify";
import type { SyncRow } from "@/lib/sync/protocol";

import mcp from "../../messages/mcp.json";

// RL-100: the three tools of `/mcp`, one table. None deletes or rewrites a row: the record only gains rows (RL-70).

const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
// Each call adds a search to the record; a repeat adds another, as a second lookup in the app would.
const ADD: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const params = mcp.params;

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
