import { z } from "zod";

export const DIARY_FOLDER = "Diario";

/** The diary and its subfolders. */
export function isDiaryFolder(folder: string): boolean {
  return folder === DIARY_FOLDER || folder.startsWith(`${DIARY_FOLDER}/`);
}

export type DiaryEntryFailure = "entryEmpty" | "entryTooLong" | "entryInvalid";

// One line (RC-12): the diary entry is a bullet, so a break would end it. Each message is the key the form shows.
export const diaryEntrySchema = z
  .string()
  .trim()
  .min(1, "entryEmpty")
  .max(2000, "entryTooLong")
  .regex(/^[^\r\n]+$/, "entryInvalid");

// The entry as it is written, or the refusal the schema gives it.
export function parseDiaryEntry(text: string): { line: string; error?: undefined } | { line?: undefined; error: DiaryEntryFailure } {
  const parsed = diaryEntrySchema.safeParse(text);
  return parsed.success ? { line: parsed.data } : { error: parsed.error.issues[0].message as DiaryEntryFailure };
}

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// The civil day in Bogotá (the title of its note, RC-10) and the time of day (RC-12).
export function bogotaNow(at: Date = new Date()): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// A line written on a past day has no hour: it was not said then.
export const diaryLine = (time: string | null, text: string) => (time === null ? `- ${text}` : `- ${time} ${text}`);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The civil day `days` after (or before) `date`, both as `AAAA-MM-DD`. */
export function shiftDay(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/** A real civil day no later than `today`, or null: the day a diary line may be written on (RC-70). */
export function dayUpTo(raw: string | string[] | undefined, today: string): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const at = value && DAY.test(value) ? new Date(`${value}T12:00:00Z`) : null;
  // A date the calendar rolled over (the 30th of February) is not the one that was asked for.
  if (!value || !at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value) return null;
  return value > today ? null : value;
}

/** RC-70: the day `/hoy?dia=` asks for: a real civil day no later than today; anything else is today. */
export const parseDay = (raw: string | string[] | undefined, today: string): string => dayUpTo(raw, today) ?? today;
