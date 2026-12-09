// Each unit and how many seconds it holds; the first one a gap reaches wins. A year is twelve 30-day months, so
// 360 days already reads as a year, as the formatter's rounding would have it.
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_104_000],
  ["month", 2_592_000],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

// The unit «hace…» speaks in: the largest that is at least one, a minute at the least. The words come from
// next-intl's `relativeTime(from, { now, unit })`.
export function agoUnit(from: Date, now: Date = new Date()): Intl.RelativeTimeFormatUnit {
  const seconds = (now.getTime() - from.getTime()) / 1000;
  return UNITS.find(([, size]) => seconds >= size)?.[0] ?? "minute";
}

/** Under a minute ago: «ahora», never «hace 0 minutos». */
export const isJustNow = (from: Date, now: Date = new Date()): boolean => now.getTime() - from.getTime() < 60_000;
