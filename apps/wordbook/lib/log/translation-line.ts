import type { Sense } from "@/lib/dictionary/index-build";
import { splitRare } from "@/lib/dictionary/rare-sense";

// The module 27 wire schema and the row this fills agree on the same 120.
const TRANSLATION_MAX_CHARS = 120;
const TRANSLATION_MAX_SENSES = 3;
const SEPARATOR = ", ";

// Ends at the last whole translation that fits; a single translation over the
// cap ends at the last space before it. Adds no ellipsis.
export function cutTranslation(text: string): string {
  if (text.length <= TRANSLATION_MAX_CHARS) return text;
  const atSeparator = text.lastIndexOf(SEPARATOR, TRANSLATION_MAX_CHARS);
  if (atSeparator > 0) return text.slice(0, atSeparator);
  const atSpace = text.lastIndexOf(" ", TRANSLATION_MAX_CHARS);
  return text.slice(0, atSpace > 0 ? atSpace : TRANSLATION_MAX_CHARS);
}

// The first three senses, in order, leaving out a rare one while a common one stands; a translation said
// twice keeps its first place.
export function formatSenseTranslations(senses: readonly Sense[]): string {
  const unique = new Set(
    splitRare(senses).shown.slice(0, TRANSLATION_MAX_SENSES).flatMap((sense) => sense.translations),
  );
  return cutTranslation([...unique].join(SEPARATOR));
}

/** Translations as the record stores them, one line cut to what it admits. */
export function joinTranslations(items: readonly string[]): string {
  return cutTranslation(items.join(SEPARATOR));
}

// A stored line back into its translations: the senses joined them with the same separator.
export function splitTranslations(text: string): string[] {
  return text.split(SEPARATOR).filter((part) => part !== "");
}

// The translations a reader sees before asking for the rest.
export const TRANSLATIONS_SHOWN = 3;

// The glosses an entry's own line draws: each without a trailing «...» or «…» the data may end it on,
// none empty, none twice.
export function cleanGlosses(items: readonly string[]): string[] {
  return [...new Set(items.map((item) => item.replace(/\s*(\.{3}|…)$/, "").trim()).filter((item) => item !== ""))];
}

// The first `limit` (three by default), and how many wait behind «ver más».
export function previewTranslations(
  items: readonly string[],
  limit: number = TRANSLATIONS_SHOWN,
): { shown: string[]; hidden: number } {
  return { shown: items.slice(0, limit), hidden: Math.max(0, items.length - limit) };
}
