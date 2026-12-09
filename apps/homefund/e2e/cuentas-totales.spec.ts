/**
 * Cuentas' pockets (RF-357): «Libre» is not drawn while a pocket is below zero, a pocket below zero says what it spent
 * beyond what it held and one tap passes it from its account.
 */
import { randomUUID } from "node:crypto";

import { expect } from "@playwright/test";

import { addCivilDays, todayInBogota } from "@/lib/dates";

import { fixtureSql } from "../scripts/harness/fixtures";
import { asHarnessUser, readScope, test } from "./global-setup";

const scope = readScope();
const stamp = randomUUID().slice(0, 8);
const TODAY = todayInBogota();

const ids = { parent: randomUUID(), pocket: randomUUID(), other: randomUUID() };
const names = { parent: `Ahorros ${stamp}`, pocket: `Bolsillo ${stamp}`, other: `Efectivo ${stamp}` };

test.beforeEach(async () => {
  await asHarnessUser(async (tx) => {
    const opened = addCivilDays(TODAY, -40);
    await tx`
      insert into accounts (id, owner_user_id, name, kind, subtype, initial_balance_cents, initial_balance_on)
      values
        (${ids.parent}, ${scope.userId}, ${names.parent}, 'asset', 'bank', 90_000_000, ${opened}),
        (${ids.pocket}, ${scope.userId}, ${names.pocket}, 'asset', 'bank', 0, ${opened}),
        (${ids.other}, ${scope.userId}, ${names.other}, 'asset', 'cash', 12_000_000, ${opened})`;
    await tx`update accounts set parent_account_id = ${ids.parent} where id = ${ids.pocket}`;
    // The pocket spends 150.000 it never held.
    const [spent] = await tx<{ id: string }[]>`
      insert into transactions (from_account_id, amount_cents, occurred_at, description)
      values (${ids.pocket}, 15_000_000, ${TODAY}, ${`Gasto bolsillo ${stamp}`}) returning id`;
    await tx`insert into transaction_splits (transaction_id, category_id, amount_cents) values (${spent.id}, ${scope.categoryId}, 15_000_000)`;
  });
});

test.afterEach(async () => {
  const all = Object.values(ids);
  await fixtureSql`delete from transactions where from_account_id in ${fixtureSql(all)} or to_account_id in ${fixtureSql(all)}`;
  await fixtureSql`delete from accounts where id = ${ids.pocket}`;
  await fixtureSql`delete from accounts where id in ${fixtureSql(all)}`;
});

test("«Libre» is gone while a pocket is below zero, and the pocket says what it spent beyond what it held", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/es/settings/accounts");

  const parent = page.getByRole("row").filter({ hasText: names.parent }).filter({ visible: true }).first();
  await expect(parent).toBeVisible();
  await expect(parent).not.toContainText("Libre");
  const pocket = page.getByRole("row").filter({ hasText: names.pocket }).filter({ visible: true });
  await expect(pocket).toContainText(/Gastó \$\s150\.000 más de lo que tenía/);
});

test("one tap on «Pasar» moves what the pocket lacks from its account, and «Libre» returns as the total", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/es/settings/accounts");

  const pocket = page.getByRole("row").filter({ hasText: names.pocket }).filter({ visible: true });
  await pocket.getByRole("button", { name: new RegExp(`^Pasar \\$\\s150\\.000 desde ${names.parent}$`) }).click();

  await expect(pocket).not.toContainText("Gastó");
  const [moved] = await fixtureSql<{ amount_cents: string; kind: string }[]>`
    select amount_cents::text, kind from transactions where from_account_id = ${ids.parent} and to_account_id = ${ids.pocket}`;
  expect(moved).toMatchObject({ amount_cents: "15000000", kind: "transfer" });
});
