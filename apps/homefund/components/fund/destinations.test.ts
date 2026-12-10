import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRIMARY_KEYS,
  SHEET_KEYS,
  MORE_KEYS,
  destinations,
  isCurrent,
  isMorePath,
} from "./destinations";

const hrefs = (keys: readonly Parameters<typeof destinations>[0][number][], hasGroup: boolean) =>
  destinations(keys, hasGroup).map((one) => one.href);

test("the phone's sheet leads with Planeación's screens and Reportes, and no row leads to the hub", () => {
  assert.deepEqual(hrefs(SHEET_KEYS.phone.lead, false), [
    "/planning/budgets",
    "/planning/goals",
    "/planning/upcoming",
    "/planning/subscriptions",
    "/planning/debts",
    "/reports",
  ]);
  for (const keys of [SHEET_KEYS.phone.lead, SHEET_KEYS.phone.rest, SHEET_KEYS.header.rest]) {
    assert.ok(!hrefs(keys, true).includes("/planning"));
    assert.ok(!hrefs(keys, false).includes("/settings/audit"));
  }
});

test("the header's sheet repeats no destination the header already lists", () => {
  const listed = new Set([...hrefs(PRIMARY_KEYS, true), ...hrefs(MORE_KEYS, true)]);
  for (const href of hrefs(SHEET_KEYS.header.rest, true)) assert.ok(!listed.has(href), href);
});

test("«Crear un fondo» appears only without a fund, Miembros only with one", () => {
  assert.ok(hrefs(SHEET_KEYS.phone.rest, false).includes("/onboarding"));
  assert.ok(!hrefs(SHEET_KEYS.phone.rest, true).includes("/onboarding"));
  assert.ok(hrefs(SHEET_KEYS.phone.rest, true).includes("/settings/members"));
  assert.ok(!hrefs(SHEET_KEYS.phone.rest, false).includes("/settings/members"));
});

test("a settings page lights «Más», and Ajustes any page the menu does not name", () => {
  assert.ok(isMorePath("/settings/accounts/reconcile"));
  assert.ok(isMorePath("/settings/categories"));
  assert.ok(isMorePath("/settings/labels/abc"));
  assert.ok(!isMorePath("/settings/data"));
  assert.ok(!isMorePath("/settings/webhooks"));
  assert.ok(isCurrent("/settings/accounts/reconcile", "/settings/accounts"));
});
