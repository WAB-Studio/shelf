import { z } from "zod";

export const DIARY_FOLDER = "Diario";

// One line (RC-12): the diary entry is a bullet, so a break would end it.
export const diaryEntrySchema = z.string().trim().min(1).max(2000).regex(/^[^\r\n]+$/);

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

export const diaryLine = (time: string, text: string) => `- ${time} ${text}`;
