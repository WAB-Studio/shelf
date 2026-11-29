import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import {
  ACCOUNT_SUBTYPES,
  SUBTYPES_BY_KIND,
  createAccountSchema,
  openAccountSchema,
  updateAccountSchema,
} from "./account";

const createBase = {
  name: "Cuenta",
  kind: "asset",
  subtype: "bank",
  placement: "personal",
  institution: null,
  settlementCurrency: "COP",
  amount: "1000",
  balanceOn: "2020-01-01",
};

const updateBase = {
  accountId: "11111111-1111-4111-8111-111111111111",
  name: "Cuenta",
  kind: "asset",
  subtype: "bank",
  placement: "personal",
  isShared: false,
  institution: null,
  settlementCurrency: "COP",
  amount: "1000",
  balanceOn: "2020-01-01",
};

function issues(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((i) => ({ message: i.message, path: i.path }));
}

test("the form's list is the new words", () => {
  assert.deepEqual([...ACCOUNT_SUBTYPES], ["bank", "cash", "card", "loan", "receivable"]);
  assert.deepEqual(
    { asset: [...SUBTYPES_BY_KIND.asset], liability: [...SUBTYPES_BY_KIND.liability] },
    { asset: ["bank", "cash", "receivable"], liability: ["card", "loan"] },
  );
});

test("create refuses an old word with one subtypeInvalid issue", () => {
  for (const old of ["bancaria", "efectivo", "tarjeta"]) {
    assert.deepEqual(issues(createAccountSchema, { ...createBase, subtype: old }), [
      { message: "accounts.errors.subtypeInvalid", path: ["subtype"] },
    ]);
  }
});

test("create refuses a payload with no subtype with one subtypeInvalid issue", () => {
  assert.deepEqual(issues(createAccountSchema, { ...createBase, subtype: undefined }), [
    { message: "accounts.errors.subtypeInvalid", path: ["subtype"] },
  ]);
});

test("update refuses an old word with one subtypeInvalid issue", () => {
  for (const old of ["bancaria", "efectivo", "tarjeta"]) {
    assert.deepEqual(issues(updateAccountSchema, { ...updateBase, subtype: old }), [
      { message: "accounts.errors.subtypeInvalid", path: ["subtype"] },
    ]);
  }
});

test("create refuses cash on a liability", () => {
  assert.deepEqual(issues(createAccountSchema, { ...createBase, kind: "liability", subtype: "cash" }), [
    { message: "accounts.errors.subtypeKindMismatch", path: ["subtype"] },
  ]);
});

test("update refuses a card on an asset", () => {
  assert.deepEqual(issues(updateAccountSchema, { ...updateBase, kind: "asset", subtype: "card" }), [
    { message: "accounts.errors.subtypeKindMismatch", path: ["subtype"] },
  ]);
});

test("create accepts each valid pair and returns the same word", () => {
  for (const [kind, subtype] of [
    ["asset", "bank"],
    ["asset", "cash"],
    ["liability", "card"],
  ]) {
    const result = createAccountSchema.safeParse({ ...createBase, kind, subtype });
    assert.equal(result.success, true);
    assert.equal(result.data?.subtype, subtype);
  }
});

test("update refuses a holder on a personal account with one holderInvalid issue", () => {
  assert.deepEqual(
    issues(updateAccountSchema, { ...updateBase, holderMemberId: "22222222-2222-4222-8222-222222222222" }),
    [{ message: "accounts.errors.holderInvalid", path: ["holderMemberId"] }],
  );
});

test("update accepts a holder on a group account", () => {
  const result = updateAccountSchema.safeParse({
    ...updateBase,
    placement: "group",
    holderMemberId: "22222222-2222-4222-8222-222222222222",
  });
  assert.equal(result.success, true);
});

const cardBase = { ...createBase, kind: "liability", subtype: "card" };

test("opening a card without its cupo is refused with one creditLimitRequired issue", () => {
  assert.deepEqual(issues(openAccountSchema, cardBase), [
    { message: "debts.errors.creditLimitRequired", path: ["creditLimit"] },
  ]);
  assert.equal(openAccountSchema.safeParse({ ...cardBase, creditLimit: "5000000" }).success, true);
});

test("a cupo on anything but a card is refused with cupoOnlyCard", () => {
  assert.deepEqual(issues(openAccountSchema, { ...createBase, creditLimit: "5000000" }), [
    { message: "debts.errors.cupoOnlyCard", path: ["creditLimit"] },
  ]);
  assert.equal(openAccountSchema.safeParse(createBase).success, true);
});

test("the cupo is read in the currency the card settles in, two decimals for every currency (RF-126)", () => {
  assert.equal(openAccountSchema.safeParse({ ...cardBase, creditLimit: "5000000.5055" }).success, false);
  assert.equal(openAccountSchema.safeParse({ ...cardBase, creditLimit: "5000000.50" }).success, true);
  assert.equal(
    openAccountSchema.safeParse({ ...cardBase, settlementCurrency: "USD", creditLimit: "5000.50" }).success,
    true,
  );
});

test("the spreadsheet's schema still opens a card with no cupo", () => {
  assert.equal(createAccountSchema.safeParse(cardBase).success, true);
});
