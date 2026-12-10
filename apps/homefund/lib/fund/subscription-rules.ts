import { addCivilDays, addCivilMonths } from "@/lib/dates";

// A charge of one series on one day, in integer cents.
export type SeriesCharge = { date: string; cents: number };

export type SubscriptionCadence = "monthly" | "yearly";

// What a series that is a subscription says about itself.
export type Subscription = {
  cadence: SubscriptionCadence;
  typicalCents: number;
  occurrences: number;
  firstDate: string;
  lastDate: string;
  lastCents: number;
  // The charge before the last one: what «antes» names when the price moved.
  previousCents: number;
  priceChange: "up" | "down" | null;
  nextExpected: string;
  active: boolean;
};

// A subscription is one merchant charged about the same amount on a regular monthly or yearly cadence (RF-311,
// RF-370): at least two charges, a median gap of a month or of a year, two thirds of the gaps and of the steps from
// one amount to the next holding steady. Trips of loose amounts on loose days, a weekly habit and a shop one goes to often are never one.
const MIN_OCCURRENCES = 2;
const CADENCES = [
  // A subscription is still running while its next charge is at most `graceDays` late.
  { cadence: "monthly", gap: { min: 25, max: 35 }, months: 1, graceDays: 10 },
  { cadence: "yearly", gap: { min: 350, max: 380 }, months: 12, graceDays: 30 },
] as const;
// An amount stays steady within this percent of the charge before it, either way.
const AMOUNT_TOLERANCE_PERCENT = 10;
// The last charge moved the price when it differs from the one before by more than this percent; less is a
// card's exchange rate or rounding, not a new price.
const PRICE_CHANGE_PERCENT = 2;

function daysBetween(from: string, to: string): number {
  let days = 0;
  for (let day = from; day < to; day = addCivilDays(day, 1)) days += 1;
  return days;
}

// The lower median, the one a SQL `percentile_disc(0.5)` answers.
function lowerMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length / 2) - 1];
}

function near(cents: number, reference: number): boolean {
  return Math.abs(cents - reference) * 100 <= reference * AMOUNT_TOLERANCE_PERCENT;
}

function moved(previous: number, last: number): boolean {
  return Math.abs(last - previous) * 100 > previous * PRICE_CHANGE_PERCENT;
}

// A price changed only when the two charges before the last held one price (RF-371): two charges alone, or charges that
// keep following an exchange rate or an interest, name no price to compare with.
function priceChangeOf(ordered: SeriesCharge[]): Subscription["priceChange"] {
  const [before, previous, last] = ordered.slice(-3).map((charge) => charge.cents);
  if (ordered.length < 3 || moved(before, previous) || !moved(previous, last)) return null;
  return last > previous ? "up" : "down";
}

/**
 * Reads a merchant's charges, one per day, as a subscription or as nothing. Integer arithmetic throughout: a charge is
 * steady when 100 × its distance to the one before lies within the tolerance of 100 × that one.
 */
export function readSubscription(charges: SeriesCharge[], today: string): Subscription | null {
  if (charges.length < MIN_OCCURRENCES) return null;
  const ordered = [...charges].sort((a, b) => a.date.localeCompare(b.date));
  const gaps = ordered.slice(1).map((charge, index) => daysBetween(ordered[index].date, charge.date));
  const typicalCents = lowerMedian(ordered.map((charge) => charge.cents));
  const medianGap = lowerMedian(gaps);
  const rule = CADENCES.find(({ gap }) => medianGap >= gap.min && medianGap <= gap.max);
  if (rule === undefined) return null;

  const last = ordered[ordered.length - 1];
  const previous = ordered[ordered.length - 2];
  const steadyGaps = gaps.filter((gap) => gap >= rule.gap.min && gap <= rule.gap.max).length;
  // Each charge is held against the one before it, not against the median, so a series that raised its price once
  // stays one series while one that keeps drifting is none.
  const steadySteps = ordered.slice(1).filter((charge, index) => near(charge.cents, ordered[index].cents)).length;
  if (3 * steadyGaps < 2 * gaps.length || 3 * steadySteps < 2 * gaps.length) return null;

  const nextExpected = addCivilMonths(last.date, rule.months);
  return {
    cadence: rule.cadence,
    typicalCents,
    occurrences: ordered.length,
    firstDate: ordered[0].date,
    lastDate: last.date,
    lastCents: last.cents,
    previousCents: previous.cents,
    priceChange: priceChangeOf(ordered),
    nextExpected,
    active: addCivilDays(nextExpected, rule.graceDays) >= today,
  };
}

// The day a rule confirmed from a subscription first books: the next expected charge, or the one after it when that
// day is already today or past, so the rule never books a charge the person already has.
export function firstRunOf(nextExpected: string, cadence: SubscriptionCadence, today: string): string {
  const months = cadence === "yearly" ? 12 : 1;
  let day = nextExpected;
  while (day <= today) day = addCivilMonths(day, months);
  return day;
}
