"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";

import { bogotaNow, DIARY_FOLDER, diaryLine, parseDiaryEntry, type DiaryEntryFailure } from "@/lib/notes/diary";
import { withCerebroDb } from "@/lib/session";

export type AppendDiaryResult = { ok: true } | { ok: false; error: DiaryEntryFailure | "entryRefused" };

// RC-12: one line at the end of today's note, created by the first one. The function takes the lock, so two at once both land.
export async function appendDiary(text: string): Promise<AppendDiaryResult> {
  const entry = parseDiaryEntry(text);
  if (entry.error) return { ok: false, error: entry.error };

  const { date, time } = bogotaNow();
  try {
    await withCerebroDb((tx) => tx.execute(sql`select * from cerebro.append_to_note(${date}, ${diaryLine(time, entry.line)}, 'web', ${DIARY_FOLDER})`));
  } catch (error) {
    console.error("diary append refused", error);
    return { ok: false, error: "entryRefused" };
  }
  revalidatePath("/hoy");
  return { ok: true };
}
