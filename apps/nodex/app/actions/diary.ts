"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";

import { bogotaNow, dayUpTo, DIARY_FOLDER, diaryLine, parseDiaryEntry, type DiaryEntryFailure } from "@/lib/notes/diary";
import { withNodexDb } from "@/lib/session";

export type AppendDiaryResult = { ok: true } | { ok: false; error: DiaryEntryFailure | "entryRefused" };

// RC-12, RC-70: one line at the end of a day's note, created by the first one: today's, or a past day's when `day` names it
// (a line on a past day carries no hour). The function takes the lock, so two at once both land.
export async function appendDiary(text: string, day?: string): Promise<AppendDiaryResult> {
  const entry = parseDiaryEntry(text);
  if (entry.error) return { ok: false, error: entry.error };

  const { date: today, time } = bogotaNow();
  const date = day === undefined ? today : dayUpTo(day, today);
  if (date === null) return { ok: false, error: "entryRefused" };
  try {
    await withNodexDb((tx) => tx.execute(sql`select * from nodex.append_to_note(${date}, ${diaryLine(date === today ? time : null, entry.line)}, 'web', ${DIARY_FOLDER})`));
  } catch (error) {
    console.error("diary append refused", error);
    return { ok: false, error: "entryRefused" };
  }
  revalidatePath("/hoy");
  return { ok: true };
}
