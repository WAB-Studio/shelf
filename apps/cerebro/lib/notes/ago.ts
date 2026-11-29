const format = new Intl.RelativeTimeFormat("es", { numeric: "always" });

// Each unit and how many seconds it holds; the first one a gap reaches wins.
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

// «hace 3 horas»: the largest unit that is at least one; under a minute it says «hace 0 minutos».
export function ago(from: Date, now: Date = new Date()): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 1000));
  const [unit, size] = UNITS.find(([, size]) => seconds >= size) ?? ["minute", 60];
  return format.format(-Math.floor(seconds / size), unit);
}
