import "server-only";

import { sql } from "drizzle-orm";

import { normaliseHeadword } from "@/lib/dictionary/format";
import { gradedCard, savedRows, type SaveWordInput } from "@/lib/mcp/tools";
import type { ReviewGrade } from "@/lib/review/schedule";
import type { ReviewWireEntry } from "@/lib/sync/review-protocol";
import type { Transaction } from "@/lib/session";
import { MCP_DEVICE_LABEL } from "@/lib/sync/device-label";
import { writeUpload } from "@/lib/sync/upload";
import { splitAroundWord } from "@/lib/word/mark-word";

// What `/mcp` reads and writes in the reader's copy (RL-100). Every statement runs under `withReaderDb`, so the
// policies on `reading.lookups` decide the rows; `auth.uid()` is the caller.

// RL-63's «case and accents aside»: every combining mark dropped after decomposing, as `normaliseQuery` does.
const folded = (value: ReturnType<typeof sql>) => sql`regexp_replace(normalize(lower(${value}), NFD), '[\\u0300-\\u036f]', '', 'g')`;

// A timestamp as ISO text: a raw `execute` hands back the driver's own text form, not a `Date`.
const iso = (column: ReturnType<typeof sql>) => sql`to_char(${column} at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

// A word is the lemma it reached, or what was typed when it reached none.
const wordKey = sql`coalesce(headword, normalised)`;

export type SavedWord = { word: string; translation: string | null; definition: string | null; times: number; lastAt: string };

export async function searchWords(tx: Transaction, query: string | undefined, limit: number): Promise<SavedWord[]> {
  const wanted = folded(sql`${query?.replace(/\s+/g, " ") ?? ""}::text`);
  const match = query === undefined ? sql`true` : sql`(strpos(${folded(wordKey)}, ${wanted}) > 0 or strpos(${folded(sql`text`)}, ${wanted}) > 0 or strpos(${folded(sql`coalesce(translation, '')`)}, ${wanted}) > 0)`;
  return tx.execute<SavedWord>(sql`
    select ${wordKey} as word,
      (array_agg(translation order by at desc) filter (where translation is not null))[1] as translation,
      (array_agg(definition order by at desc) filter (where definition is not null))[1] as definition,
      count(*)::int as times, ${iso(sql`max(at)`)} as "lastAt"
    from reading.lookups
    where user_id = auth.uid() and kind = 'word' and outcome <> 'miss' and ${match}
    group by ${wordKey}
    order by max(at) desc
    limit ${limit}`);
}

type Search = { text: string; outcome: string; translation: string | null; definition: string | null; at: string };

// Phrases are read newest first up to this many, then matched here: an inflected form needs the resolver, not SQL.
const PHRASES_READ = 1000;
const PHRASES_SHOWN = 10;
const SEARCHES_SHOWN = 100;

/** One word's searches and the reader's phrases that carry it, as `/registro` and the margin draw them. */
export async function getWord(tx: Transaction, word: string) {
  const key = normaliseHeadword(word);
  const [searches, phrases] = await Promise.all([
    tx.execute<Search>(sql`
      select text, outcome, translation, definition, ${iso(sql`at`)} as at
      from reading.lookups
      where user_id = auth.uid() and kind = 'word' and outcome <> 'miss' and (headword = ${key} or normalised = ${key})
      order by lookups.at desc limit ${SEARCHES_SHOWN}`),
    tx.execute<{ text: string; translation: string | null }>(sql`
      select text, translation from reading.lookups
      where user_id = auth.uid() and kind = 'phrase' and outcome = 'translated'
      order by at desc limit ${PHRASES_READ}`),
  ]);
  const forms = [key, ...searches.map((search) => normaliseHeadword(search.text))];
  return { word: key, found: searches.length > 0, searches, phrases: carrying(phrases, forms, PHRASES_SHOWN) };
}

type Phrase = { text: string; translation: string | null };

// The phrases, newest first, that carry one of the word's forms, each once.
function carrying(phrases: Phrase[], forms: string[], max: number): Phrase[] {
  const wanted = [...new Set(forms)];
  const seen = new Set<string>();
  const found: Phrase[] = [];
  for (const phrase of phrases) {
    if (found.length === max) break;
    const id = phrase.text.trim().toLowerCase();
    if (seen.has(id) || !splitAroundWord(phrase.text, wanted).some((piece) => piece.hit)) continue;
    seen.add(id);
    found.push(phrase);
  }
  return found;
}

export type DueWord = { word: string; translation: string | null; sentence: Phrase | null; due: string };

/**
 * RL-101: the copy's review cards already due, the most overdue first, each a word the reader looked up (a phrase's
 * card stays out), with its latest translation and the newest phrase the reader read it in.
 */
export async function dueWords(tx: Transaction, now: number, limit: number): Promise<DueWord[]> {
  const [due, phrases] = await Promise.all([
    tx.execute<{ word: string; due: string; translation: string | null; forms: string[] }>(sql`
      select e.key as word, ${iso(sql`to_timestamp((e.card->>'due')::bigint / 1000.0)`)} as due,
        (select l.translation from reading.lookups l
         where l.user_id = auth.uid() and l.kind = 'word' and l.outcome <> 'miss' and ${wordKey} = e.key
           and l.translation is not null
         order by l.at desc limit 1) as translation,
        array(select distinct l.normalised from reading.lookups l
              where l.user_id = auth.uid() and l.kind = 'word' and ${wordKey} = e.key) as forms
      from reading.review_entries e
      where e.user_id = auth.uid() and not e.gone and e.card is not null and (e.card->>'due')::bigint <= ${now}
        and exists (select 1 from reading.lookups l
                    where l.user_id = auth.uid() and l.kind = 'word' and l.outcome <> 'miss' and ${wordKey} = e.key)
      order by (e.card->>'due')::bigint, e.key
      limit ${limit}`),
    tx.execute<Phrase>(sql`
      select text, translation from reading.lookups
      where user_id = auth.uid() and kind = 'phrase' and outcome = 'translated'
      order by at desc limit ${PHRASES_READ}`),
  ]);
  return due.map(({ forms, ...word }) => ({ ...word, sentence: carrying(phrases, [word.word, ...forms], 1)[0] ?? null }));
}

export type Graded = { status: "ok"; word: string; due: string } | { status: "notInReview" | "stale" };

/**
 * RL-101: one grade, written where the sync round reads the review (RL-93): the card's next version replaces the
 * stored one only when it is later, as a device's would, and the trigger moves the download cursor so every device
 * brings it down. The row is locked first, so a sync round landing between the read and the write waits.
 */
export async function gradeWord(tx: Transaction, word: string, grade: ReviewGrade, now: number): Promise<Graded> {
  const key = normaliseHeadword(word);
  const [entry] = await tx.execute<{ at: string; card: NonNullable<ReviewWireEntry["card"]> }>(sql`
    select "at", card from reading.review_entries
    where user_id = auth.uid() and key = ${key} and not gone and card is not null
    for update`);
  if (entry === undefined) return { status: "notInReview" };
  const next = gradedCard(key, entry.card, grade, now);
  const written = await tx.execute(sql`
    update reading.review_entries set "at" = ${next.at}, card = ${JSON.stringify(next.card)}::text::jsonb
    where user_id = auth.uid() and key = ${key} and "at" < ${next.at}
    returning 1`);
  if (written.length === 0) return { status: "stale" };
  return { status: "ok", word: key, due: new Date(next.card.due).toISOString() };
}

export type Saved = { status: "ok"; word: string; sentence: boolean } | { status: "quota" | "retired" };

/**
 * Adds the save as the reader's Claude device would upload it, through the copy's own statement (`writeUpload`):
 * the daily cap, the retired-device refusal and the device's seal hold as they do for a phone. The `:sync-quota`
 * lock comes first, in a statement of its own, so the next number on the device is read after any save that
 * held it committed; a retired Claude device is left retired and the next save starts a new one.
 */
export async function saveWord(tx: Transaction, userId: string, input: SaveWordInput): Promise<Saved> {
  // Sent together, run in order on the one connection: the slot's snapshot is still taken after the lock.
  const [, [slot]] = await Promise.all([
    tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}::text || ':sync-quota', 0))`),
    tx.execute<{ device_id: string; next_id: number }>(sql`
    with device as (
      select coalesce(
        (select device_id from reading.devices
         where user_id = ${userId} and label = ${MCP_DEVICE_LABEL} and retired_at is null
         order by created_at desc limit 1),
        gen_random_uuid()) as device_id
    )
    select device.device_id, 1 + greatest(
      (select coalesce(max(local_id), 0) from reading.lookups l where l.user_id = ${userId} and l.device_id = device.device_id),
      (select coalesce(max(local_id), 0) from reading.lookup_tombstones t where t.user_id = ${userId} and t.device_id = device.device_id)
    )::int as next_id
    from device`),
  ]);
  const rows = savedRows(input, slot.device_id, slot.next_id, Date.now());
  const upload = await writeUpload(tx, userId, slot.device_id, MCP_DEVICE_LABEL, rows);
  if (upload.status !== "ok") return upload;
  // A row the statement skipped would be a save that says it saved: roll the whole call back instead.
  if (upload.accepted !== rows.length) throw new Error("a save wrote fewer rows than it built");
  return { status: "ok", word: rows[0].normalised, sentence: rows.length > 1 };
}
