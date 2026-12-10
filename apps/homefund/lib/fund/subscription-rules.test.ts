import assert from "node:assert/strict";
import { test } from "node:test";

import { firstRunOf, readSubscription } from "./subscription-rules";

const TODAY = "2026-11-17";

test("a merchant charged the same amount every month is a subscription, with two charges already", () => {
  const netflix = readSubscription(
    [
      { date: "2026-10-08", cents: 44_900_00 },
      { date: "2026-11-08", cents: 44_900_00 },
    ],
    TODAY,
  );
  assert.deepEqual(netflix, {
    cadence: "monthly",
    typicalCents: 44_900_00,
    occurrences: 2,
    firstDate: "2026-10-08",
    lastDate: "2026-11-08",
    lastCents: 44_900_00,
    previousCents: 44_900_00,
    priceChange: null,
    nextExpected: "2026-12-08",
    active: true,
  });
});

test("trips of loose amounts on loose days are never a subscription", () => {
  const uber = readSubscription(
    [
      { date: "2026-10-06", cents: 18_500_00 },
      { date: "2026-10-14", cents: 22_000_00 },
      { date: "2026-11-04", cents: 16_800_00 },
      { date: "2026-11-12", cents: 24_300_00 },
    ],
    TODAY,
  );
  assert.equal(uber, null);
});

test("the same amount on a weekly rhythm is not a monthly subscription", () => {
  const weekly = [0, 7, 14, 21].map((back) => ({ date: `2026-10-${String(1 + back).padStart(2, "0")}`, cents: 10_000_00 }));
  assert.equal(readSubscription(weekly, TODAY), null);
});

test("an amount that drifts within ten percent still counts, one that drifts further does not", () => {
  const near = [
    { date: "2026-08-10", cents: 100_000_00 },
    { date: "2026-09-10", cents: 105_000_00 },
    { date: "2026-10-10", cents: 100_000_00 },
  ];
  assert.equal(readSubscription(near, TODAY)?.occurrences, 3);
  const far = [
    { date: "2026-08-10", cents: 100_000_00 },
    { date: "2026-09-10", cents: 140_000_00 },
    { date: "2026-10-10", cents: 180_000_00 },
  ];
  assert.equal(readSubscription(far, TODAY), null);
});

test("a subscription whose next charge is long overdue is no longer running", () => {
  const stopped = readSubscription(
    [
      { date: "2026-05-08", cents: 26_900_00 },
      { date: "2026-06-08", cents: 26_900_00 },
    ],
    TODAY,
  );
  assert.equal(stopped?.active, false);
});

test("one charge is not a series", () => {
  assert.equal(readSubscription([{ date: "2026-11-08", cents: 26_900_00 }], TODAY), null);
});

test("a charge once a year is a yearly subscription, next expected a year after the last (RF-370)", () => {
  const storage = readSubscription(
    [
      { date: "2024-12-20", cents: 99_000_00 },
      { date: "2025-12-19", cents: 99_000_00 },
    ],
    TODAY,
  );
  assert.equal(storage?.cadence, "yearly");
  assert.equal(storage?.nextExpected, "2026-12-19");
  assert.equal(storage?.active, true);
});

test("a price rise keeps the series and is flagged with the price before it (RF-370)", () => {
  const rise = readSubscription(
    [
      { date: "2026-07-17", cents: 38_900_00 },
      { date: "2026-08-17", cents: 38_900_00 },
      { date: "2026-09-17", cents: 38_900_00 },
      { date: "2026-10-17", cents: 44_900_00 },
      { date: "2026-11-17", cents: 44_900_00 },
    ],
    TODAY,
  );
  assert.equal(rise?.priceChange, null, "the rise was a charge ago; the last two agree");
  assert.equal(rise?.lastCents, 44_900_00);

  const justRose = readSubscription(
    [
      { date: "2026-08-17", cents: 38_900_00 },
      { date: "2026-09-17", cents: 38_900_00 },
      { date: "2026-10-17", cents: 38_900_00 },
      { date: "2026-11-17", cents: 44_900_00 },
    ],
    TODAY,
  );
  assert.equal(justRose?.priceChange, "up");
  assert.equal(justRose?.previousCents, 38_900_00);
  assert.equal(justRose?.nextExpected, "2026-12-17");
});

test("a cent or two of exchange rate is not a new price", () => {
  const cloud = readSubscription(
    [
      { date: "2026-09-03", cents: 10_000_00 },
      { date: "2026-10-03", cents: 10_120_00 },
      { date: "2026-11-03", cents: 10_050_00 },
    ],
    TODAY,
  );
  assert.equal(cloud?.priceChange, null);
});

test("two charges, or charges that follow an exchange rate, name no price that changed (RF-371)", () => {
  const twoCharges = readSubscription(
    [
      { date: "2026-10-01", cents: 39_890_00 },
      { date: "2026-11-01", cents: 38_880_00 },
    ],
    TODAY,
  );
  assert.equal(twoCharges?.priceChange, null);
  const drifting = readSubscription(
    [
      { date: "2026-08-06", cents: 14_100_00 },
      { date: "2026-09-06", cents: 14_700_00 },
      { date: "2026-10-06", cents: 14_300_00 },
      { date: "2026-11-06", cents: 14_000_00 },
    ],
    TODAY,
  );
  assert.equal(drifting?.priceChange, null);
});

test("a confirmed subscription's rule starts on the next charge still to come", () => {
  assert.equal(firstRunOf("2026-12-08", "monthly", TODAY), "2026-12-08");
  assert.equal(firstRunOf("2026-11-17", "monthly", TODAY), "2026-12-17");
  assert.equal(firstRunOf("2026-11-10", "yearly", TODAY), "2027-11-10");
});
