import { z } from "zod";

// One feather per local day with a graded review. Days are `YYYY-MM-DD` strings, the device's own calendar.
export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export type Feathers = { streak: number; week: boolean[] };

const DAY_MS = 86_400_000;

export function shiftDay(day: string, by: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);
}

// The device's day may run up to a day ahead of or behind the server's UTC date, never further.
export function isPlausibleToday(day: string, now: number): boolean {
  const utc = new Date(now).toISOString().slice(0, 10);
  return day === utc || day === shiftDay(utc, -1) || day === shiftDay(utc, 1);
}

// The streak still counts when today has no review yet: it ends today or yesterday. `week` runs oldest to today.
export function countFeathers(days: Iterable<string>, today: string): Feathers {
  const reviewed = new Set(days);
  let cursor = reviewed.has(today) ? today : shiftDay(today, -1);
  let streak = 0;
  while (reviewed.has(cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }
  const week = Array.from({ length: 7 }, (_, i) => reviewed.has(shiftDay(today, i - 6)));
  return { streak, week };
}
