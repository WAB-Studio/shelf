import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRIMARY_KEYS,
  SHEET_KEYS,
  SIDEBAR_SECONDARY_KEYS,
  destinations,
  isCurrent,
  isSidebarSettingsPath,
} from "./destinations";

const hrefs = (keys: readonly Parameters<typeof destinations>[0][number][], hasGroup: boolean) =>
  destinations(keys, hasGroup).map((one) => one.href);

test("the phone's sheet leads with Planeación's four screens and Reportes, and no row leads to the hub", () => {
  assert.deepEqual(hrefs(SHEET_KEYS.phone.lead, false), [
    "/planning/budgets",
    "/planning/goals",
    "/planning/upcoming",
    "/planning/debts",
    "/reports",
  ]);
  for (const keys of [SHEET_KEYS.phone.lead, SHEET_KEYS.phone.rest, SHEET_KEYS.sidebar.rest]) {
    assert.ok(!hrefs(keys, true).includes("/planning"));
    assert.ok(!hrefs(keys, false).includes("/settings/audit"));
  }
});

test("the sidebar's sheet repeats no destination the sidebar already lists", () => {
  const listed = new Set([...hrefs(PRIMARY_KEYS, true), ...hrefs(SIDEBAR_SECONDARY_KEYS, true)]);
  for (const href of hrefs(SHEET_KEYS.sidebar.rest, true)) assert.ok(!listed.has(href), href);
});

test("«Crear un fondo» appears only without a fund, Miembros only with one", () => {
  assert.ok(hrefs(SHEET_KEYS.phone.rest, false).includes("/onboarding"));
  assert.ok(!hrefs(SHEET_KEYS.phone.rest, true).includes("/onboarding"));
  assert.ok(hrefs(SHEET_KEYS.phone.rest, true).includes("/settings/members"));
  assert.ok(!hrefs(SHEET_KEYS.phone.rest, false).includes("/settings/members"));
});

test("a settings page lights its own sidebar row, and Ajustes any page the rows do not name", () => {
  assert.ok(isSidebarSettingsPath("/settings/accounts/reconcile"));
  assert.ok(isSidebarSettingsPath("/settings/categories"));
  assert.ok(isSidebarSettingsPath("/settings/labels/abc"));
  assert.ok(!isSidebarSettingsPath("/settings/data"));
  assert.ok(!isSidebarSettingsPath("/settings/webhooks"));
  assert.ok(isCurrent("/settings/accounts/reconcile", "/settings/accounts"));
});
