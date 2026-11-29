/**
 * «Falta el cupo» in Cuentas (RF-324): a writable card with no cupo offers the dialog before «Cuádrala», a reader sees
 * gray text, and a card with a cupo, a loan, a bank and the archived tab show nothing.
 */
import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

import messages from "@/messages/es.json";
import { todayInBogota } from "@/lib/dates";

import { fixtureSql } from "../scripts/harness/fixtures";
import { asHarnessUser, clearGroup, readScope, seedGroup, test } from "./global-setup";

const accounts = messages.accounts;
const debts = messages.debts;
const common = messages.common;

const scope = readScope();
const stamp = randomUUID().slice(0, 8);

type Seed = { id: string; name: string; kind: "asset" | "liability"; subtype: string; archived?: boolean };

const seeds: Record<string, Seed> = {
  bare: { id: randomUUID(), name: `Sin cupo ${stamp}`, kind: "liability", subtype: "card" },
  withLimit: { id: randomUUID(), name: `Con cupo ${stamp}`, kind: "liability", subtype: "card" },
  loan: { id: randomUUID(), name: `Préstamo ${stamp}`, kind: "liability", subtype: "loan" },
  bank: { id: randomUUID(), name: `Banco ${stamp}`, kind: "asset", subtype: "bank" },
  archived: { id: randomUUID(), name: `Archivada ${stamp}`, kind: "liability", subtype: "card", archived: true },
};
const NEW_LIMIT = 8_000_000;

test.beforeAll(async () => {
  await asHarnessUser(async (tx) => {
    for (const seed of Object.values(seeds)) {
      await tx`
        insert into accounts (
          id, owner_user_id, name, kind, subtype, initial_balance_cents, initial_balance_on, archived_at)
        values (
          ${seed.id}, ${scope.userId}, ${seed.name}, ${seed.kind}, ${seed.subtype},
          ${seed.kind === "asset" ? 100_000 : -100_000}, ${todayInBogota()}, ${seed.archived ? new Date() : null})`;
    }
    await tx`
      insert into debt_terms (account_id, debt_kind, credit_limit_cents)
      values (${seeds.withLimit.id}, 'revolving', 500000000)`;
  });
});

test.afterAll(async () => {
  const ids = Object.values(seeds).map((seed) => seed.id);
  await asHarnessUser(async (tx) => {
    await tx`delete from debt_terms where account_id in ${tx(ids)}`;
    await tx`delete from accounts where id in ${tx(ids)}`;
  });
});

function band(page: Page): Locator {
  return page.locator("main > div > .rt-Box").filter({ visible: true });
}

// The innermost node carrying the account's name and its menu: a mark read inside it is that account's.
function card(page: Page, name: string): Locator {
  return band(page)
    .locator("div")
    .filter({ hasText: name })
    .filter({ has: page.getByRole("button", { name: common.actionsFor.replace("{name}", name), exact: true }) })
    .last();
}

const mark = (scopeOf: Locator) => scopeOf.getByText(accounts.cupoMissing, { exact: true });

async function showArchived(page: Page): Promise<void> {
  const segment = page.getByRole("radio", { name: accounts.archivedTab, exact: true });
  if ((await segment.count()) > 0) {
    await segment.click();
    return;
  }
  await page.getByRole("combobox", { name: accounts.statusLabel }).click();
  await page.getByRole("option", { name: accounts.archivedTab, exact: true }).click();
}

for (const [label, viewport] of [
  ["laptop", { width: 1280, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test.describe(label, () => {
    test.use({ viewport });

    test.beforeEach(async () => {
      await fixtureSql`delete from debt_terms where account_id = ${seeds.bare.id}`;
    });

    test("a card with no cupo shows the button before «Cuádrala»; nothing else does", async ({ page }) => {
      await page.goto("/es/settings/accounts");
      const bare = card(page, seeds.bare.name);
      await expect(bare.getByRole("button", { name: accounts.cupoMissing, exact: true })).toBeVisible();

      for (const other of [seeds.withLimit, seeds.loan, seeds.bank]) {
        await expect(mark(card(page, other.name))).toHaveCount(0);
      }

      await showArchived(page);
      await expect(band(page).getByText(seeds.archived.name, { exact: true })).toBeVisible();
      await expect(mark(band(page))).toHaveCount(0);
    });

    test("saving the cupo from Cuentas removes the mark", async ({ page }) => {
      await page.goto("/es/settings/accounts");
      await card(page, seeds.bare.name).getByRole("button", { name: accounts.cupoMissing, exact: true }).click();

      const dialog = page.getByRole("dialog", { name: debts.cupoTitle.replace("{name}", seeds.bare.name) });
      await dialog.getByRole("textbox", { name: debts.cupoTotalLabel }).fill(String(NEW_LIMIT));
      await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();

      await expect(page.getByText(debts.cupoSaved, { exact: true })).toBeVisible();
      await expect(dialog).toBeHidden();
      await expect(mark(card(page, seeds.bare.name))).toHaveCount(0);
      const [saved] = await fixtureSql<{ limit: string }[]>`
        select credit_limit_cents::text as "limit" from debt_terms where account_id = ${seeds.bare.id}`;
      expect(saved.limit).toBe(String(NEW_LIMIT * 100));
    });

    test("«Cancelar» writes nothing and the mark stays", async ({ page }) => {
      await page.goto("/es/settings/accounts");
      await card(page, seeds.bare.name).getByRole("button", { name: accounts.cupoMissing, exact: true }).click();

      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: common.cancel, exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(mark(card(page, seeds.bare.name))).toBeVisible();
      expect(await fixtureSql`select 1 from debt_terms where account_id = ${seeds.bare.id}`).toHaveLength(0);
    });
  });
}

test.describe("a reader", () => {
  const readerId = randomUUID();
  const readerName = `Cupo ajena ${stamp}`;

  test.beforeAll(async () => {
    await seedGroup();
    await fixtureSql`
      insert into accounts (
        id, owner_user_id, name, kind, subtype, initial_balance_cents, initial_balance_on)
      values (
        ${readerId}, ${scope.memberUserId}, ${readerName}, 'liability', 'card', -100000, ${todayInBogota()})`;
  });

  test.afterAll(async () => {
    await fixtureSql`delete from accounts where id = ${readerId}`;
    await clearGroup();
  });

  test("another member's card reads «Falta el cupo» as text, with no button", async ({ page }) => {
    await page.goto("/es/settings/accounts");
    // Another member's personal account has no «Acciones» menu, so the row is found by its name and its mark.
    const readOnly = band(page)
      .locator("div")
      .filter({ hasText: readerName })
      .filter({ has: page.getByText(accounts.cupoMissing, { exact: true }) })
      .last();
    await expect(mark(readOnly)).toBeVisible();
    await expect(readOnly.getByRole("button", { name: accounts.cupoMissing, exact: true })).toHaveCount(0);
  });
});

// Cuentas offers no card class (RF-322): a card is opened from Deudas, which asks the cupo.
test.describe("«Nueva tarjeta» asks the cupo", () => {
  const createdName = `Nueva tarjeta ${stamp}`;

  test.afterAll(async () => {
    await asHarnessUser(async (tx) => {
      await tx`delete from debt_terms where account_id in (select id from accounts where name = ${createdName})`;
      await tx`delete from accounts where name = ${createdName}`;
    });
  });

  async function fillCard(page: Page, cupo: string | null) {
    await page.goto("/es/planning/debts");
    await page.getByRole("button", { name: debts.addCard, exact: true }).filter({ visible: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: debts.nameLabel }).fill(createdName);
    await dialog.getByRole("textbox", { name: debts.owedTodayLabel }).fill("100000");
    if (cupo !== null) await dialog.getByRole("textbox", { name: debts.creditLimitLabel }).fill(cupo);
    await dialog.getByRole("button", { name: debts.save, exact: true }).click();
    return dialog;
  }

  test("an empty cupo is refused and no account is written", async ({ page }) => {
    const dialog = await fillCard(page, null);
    await expect(dialog.getByText(debts.errors.creditLimitRequired, { exact: true })).toBeVisible();
    expect(await fixtureSql`select 1 from accounts where name = ${createdName}`).toHaveLength(0);
  });

  test("with a cupo the card opens and keeps it", async ({ page }) => {
    const dialog = await fillCard(page, String(NEW_LIMIT));
    await expect(dialog).toBeHidden();
    const [saved] = await fixtureSql<{ limit: string }[]>`
      select t.credit_limit_cents::text as "limit"
      from accounts a join debt_terms t on t.account_id = a.id where a.name = ${createdName}`;
    expect(saved.limit).toBe(String(NEW_LIMIT * 100));
  });
});
