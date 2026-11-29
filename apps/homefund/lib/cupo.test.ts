import assert from "node:assert/strict";
import { test } from "node:test";

import { owedFromCupo } from "./cupo";

test("the owed is the limit less the available credit and less what is waiting to be billed", () => {
  assert.equal(owedFromCupo({ limitCents: 8_000_000_00, availableCents: 6_500_000_00, toBillCents: 120_000_00 }), 1_380_000_00);
});

test("an available credit above the limit gives a negative owed", () => {
  assert.equal(owedFromCupo({ limitCents: 1_000_00, availableCents: 1_500_00, toBillCents: 0 }), -500_00);
});
