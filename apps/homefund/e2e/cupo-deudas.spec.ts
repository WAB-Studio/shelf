/**
 * The cupo in Deudas (RF-321, RF-322, RF-324): «Falta el cupo» where a card's cupo goes, «Cambiar cupo» saving the
 * cupo alone, and a card with no rate read as «sin tasa». Four debts of one user: a card with terms and no cupo, a
 * card with no terms, a card holding only its cupo, and a loan that must never speak of cupo.
 */
import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

import messages from "@/messages/es.json";
import { todayInBogota } from "@/lib/dates";

import { fixtureSql } from "../scripts/harness/fixtures";
import { asHarnessUser, readScope, test } from "./global-setup";

const debts = messages.debts;
const common = messages.common;

const scope = readScope();
const stamp = randomUUID().slice(0, 8);

const bareLimitId = randomUUID();
const bareLimitName = `Sin cupo ${stamp}`;
const noTermsId = randomUUID();
const noTermsName = `Sin términos cupo ${stamp}`;
const onlyLimitId = randomUUID();
const onlyLimitName = `Solo cupo ${stamp}`;
const loanId = randomUUID();
const loanName = `Préstamo cupo ${stamp}`;

const OWED_CENTS = 100_000_000;
const STORED_LIMIT_CENTS = 500_000_000;
const NEW_LIMIT = 8_000_000;
const ANNUAL_RATE = "0.240000";

test.beforeAll(async () => {
  await asHarnessUser(async (tx) => {
    for (const [id, name, subtype] of [
      [bareLimitId, bareLimitName, "card"],
      [noTermsId, noTermsName, "card"],
      [onlyLimitId, onlyLimitName, "card"],
      [loanId, loanName, "loan"],
    ]) {
      await tx`
        insert into accounts (
          id, owner_user_id, name, kind, subtype, initial_balance_cents, initial_balance_on)
        values (${id}, ${scope.userId}, ${name}, 'liability', ${subtype}, ${-OWED_CENTS}, ${todayInBogota()})`;
    }
    await tx`
      insert into debt_terms (account_id, debt_kind, annual_rate, credit_limit_cents)
      values (${bareLimitId}, 'revolving', ${ANNUAL_RATE}, null),
             (${onlyLimitId}, 'revolving', null, ${STORED_LIMIT_CENTS})`;
    await tx`
      insert into debt_terms (account_id, debt_kind, annual_rate, minimum_payment_cents)
      values (${loanId}, 'installment', ${ANNUAL_RATE}, 5000000)`;
  });
});

test.afterAll(async () => {
  await asHarnessUser(async (tx) => {
    const ids = [bareLimitId, noTermsId, onlyLimitId, loanId];
    await tx`delete from debt_terms where account_id in ${tx(ids)}`;
    await tx`delete from accounts where id in ${tx(ids)}`;
  });
});

async function limitOf(id: string): Promise<{ limit: string | null; rate: string | null }> {
  const [row] = await fixtureSql<{ limit: string | null; rate: string | null }[]>`
    select credit_limit_cents::text as "limit", annual_rate::text as rate
    from debt_terms where account_id = ${id}`;
  return row;
}

async function setLimit(id: string, cents: number | null): Promise<void> {
  await asHarnessUser(async (tx) => {
    await tx`update debt_terms set credit_limit_cents = ${cents} where account_id = ${id}`;
  });
}

function digits(text: string): number {
  return Number((text.match(/\d/g) ?? []).join(""));
}

async function pageToRow(page: Page, name: string): Promise<void> {
  const table = page.getByRole("table", { name: debts.title });
  const next = page.getByRole("button", { name: debts.nextPage, exact: true });
  await expect(table).toBeVisible();
  while ((await table.getByRole("row").filter({ hasText: name }).count()) === 0) {
    if (!(await next.isVisible()) || (await next.isDisabled())) return;
    await next.click();
  }
}

function row(page: Page, name: string): Locator {
  return page.getByRole("table", { name: debts.title }).getByRole("row").filter({ hasText: name });
}

function phoneCard(page: Page, name: string, id: string): Locator {
  return page
    .locator("main")
    .getByText(name, { exact: true })
    .locator(`xpath=ancestor::*[.//a[@href="/es/planning/debts/${id}"]][1]`);
}

function rowMenu(page: Page, name: string): Locator {
  return page.getByRole("button", { name: common.actionsFor.replace("{name}", name), exact: true });
}

const missing = (scopeOf: Locator) => scopeOf.getByText(debts.cupoMissing, { exact: true });

test.describe("laptop", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeEach(async () => {
    await setLimit(bareLimitId, null);
    await setLimit(onlyLimitId, STORED_LIMIT_CENTS);
  });

  test("a card with no cupo says so, opens the dialog, and a loan never does", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, bareLimitName);
    await expect(missing(row(page, bareLimitName)).first()).toBeVisible();
    await expect(row(page, bareLimitName).getByRole("button", { name: debts.cupoMissing })).toBeVisible();

    await page.goto("/es/planning/debts");
    await pageToRow(page, noTermsName);
    await expect(missing(row(page, noTermsName)).first()).toBeVisible();
    await expect(row(page, noTermsName).getByRole("button", { name: debts.completeTerms })).toBeVisible();

    await page.goto("/es/planning/debts");
    await pageToRow(page, loanName);
    await expect(missing(row(page, loanName))).toHaveCount(0);
    await rowMenu(page, loanName).click();
    await expect(page.getByRole("menuitem", { name: debts.cupoChange, exact: true })).toHaveCount(0);
  });

  test("saving a cupo from «Falta el cupo» writes the cupo alone", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, bareLimitName);
    await row(page, bareLimitName).getByRole("button", { name: debts.cupoMissing }).click();

    const dialog = page.getByRole("dialog", { name: debts.cupoTitle.replace("{name}", bareLimitName) });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox", { name: debts.cupoTotalLabel }).fill(String(NEW_LIMIT));
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();

    await expect(page.getByText(debts.cupoSaved, { exact: true })).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(missing(row(page, bareLimitName))).toHaveCount(0);
    await expect
      .poll(async () => digits(await row(page, bareLimitName).getByRole("cell").nth(1).innerText()))
      .toBe(NEW_LIMIT - OWED_CENTS / 100);

    const saved = await limitOf(bareLimitId);
    expect(saved.limit).toBe(String(NEW_LIMIT * 100));
    expect(Number(saved.rate)).toBe(Number(ANNUAL_RATE));
  });

  test("an empty cupo is refused and sends nothing", async ({ page }) => {
    let sent = 0;
    await page.route("**/planning/debts**", (route) => {
      if (route.request().method() === "POST") sent += 1;
      return route.continue();
    });
    await page.goto("/es/planning/debts");
    await pageToRow(page, bareLimitName);
    await row(page, bareLimitName).getByRole("button", { name: debts.cupoMissing }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();
    await expect(dialog.getByText(debts.errors.creditLimitRequired, { exact: true })).toBeVisible();
    expect(sent).toBe(0);
  });

  test("the save reads «Guardando…» and holds «Cancelar» while it is pending", async ({ page }) => {
    await page.route("**/planning/debts**", async (route) => {
      if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto("/es/planning/debts");
    await pageToRow(page, bareLimitName);
    await row(page, bareLimitName).getByRole("button", { name: debts.cupoMissing }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: debts.cupoTotalLabel }).fill(String(NEW_LIMIT));
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();
    await expect(dialog.getByRole("button", { name: debts.cupoSaving })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: common.cancel, exact: true })).toBeDisabled();
    await expect(page.getByText(debts.cupoSaved, { exact: true })).toBeVisible();
  });

  test("«Cancelar» writes nothing and reopening shows the stored cupo", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, onlyLimitName);
    await rowMenu(page, onlyLimitName).click();
    await page.getByRole("menuitem", { name: debts.cupoChange, exact: true }).click();

    const dialog = page.getByRole("dialog");
    const field = dialog.getByRole("textbox", { name: debts.cupoTotalLabel });
    expect(digits(await field.inputValue())).toBe(STORED_LIMIT_CENTS / 100);
    await field.fill("1");
    await dialog.getByRole("button", { name: common.cancel, exact: true }).click();
    await expect(dialog).toBeHidden();
    expect((await limitOf(onlyLimitId)).limit).toBe(String(STORED_LIMIT_CENTS));

    await rowMenu(page, onlyLimitName).click();
    await page.getByRole("menuitem", { name: debts.cupoChange, exact: true }).click();
    expect(digits(await page.getByRole("dialog").getByRole("textbox", { name: debts.cupoTotalLabel }).inputValue())).toBe(
      STORED_LIMIT_CENTS / 100,
    );
  });

  test("«Cambiar cupo» from the menu changes only the cupo", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, onlyLimitName);
    await rowMenu(page, onlyLimitName).click();
    await page.getByRole("menuitem", { name: debts.cupoChange, exact: true }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: debts.cupoTotalLabel }).fill("9000000");
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();
    await expect(page.getByText(debts.cupoSaved, { exact: true })).toBeVisible();

    const saved = await limitOf(onlyLimitId);
    expect(saved.limit).toBe("900000000");
    expect(saved.rate).toBeNull();
  });

  test("a cupo someone else changed is refused inside the dialog and keeps what was typed", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, onlyLimitName);
    await rowMenu(page, onlyLimitName).click();
    await page.getByRole("menuitem", { name: debts.cupoChange, exact: true }).click();

    const dialog = page.getByRole("dialog");
    await setLimit(onlyLimitId, 700_000_000);
    const field = dialog.getByRole("textbox", { name: debts.cupoTotalLabel });
    await field.fill("9000000");
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();

    await expect(dialog.getByText(messages.errors.stale, { exact: true })).toBeVisible();
    expect(digits(await field.inputValue())).toBe(9_000_000);
    expect((await limitOf(onlyLimitId)).limit).toBe("700000000");
  });

  test("a card with no rate reads «sin tasa» in its line and its interest cell", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await pageToRow(page, onlyLimitName);
    const line = row(page, onlyLimitName);
    await expect(line.getByText(debts.revolvingMetaNoRate, { exact: true })).toBeVisible();
    await expect(line.getByText(debts.noRate, { exact: true })).toBeVisible();
    await expect(line).not.toContainText("0 % E.A.");

    await rowMenu(page, onlyLimitName).click();
    await expect(page.getByRole("menuitem", { name: debts.completeTerms, exact: true })).toBeVisible();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async () => {
    await setLimit(bareLimitId, null);
    await setLimit(onlyLimitId, STORED_LIMIT_CENTS);
  });

  test("the cards say «Falta el cupo», offer «Cambiar cupo», and a loan says neither", async ({ page }) => {
    await page.goto("/es/planning/debts");

    await expect(missing(phoneCard(page, bareLimitName, bareLimitId))).toBeVisible();
    await expect(missing(phoneCard(page, noTermsName, noTermsId))).toBeVisible();
    await expect(phoneCard(page, noTermsName, noTermsId).getByRole("button", { name: debts.completeTerms })).toBeVisible();

    const onlyLimit = phoneCard(page, onlyLimitName, onlyLimitId);
    await expect(onlyLimit.getByText(debts.revolvingMetaNoRate, { exact: true })).toBeVisible();
    await expect(onlyLimit.getByRole("button", { name: debts.cupoChange, exact: true })).toBeVisible();

    const loan = phoneCard(page, loanName, loanId);
    await expect(missing(loan)).toHaveCount(0);
    await expect(loan.getByRole("button", { name: debts.cupoChange, exact: true })).toHaveCount(0);
  });

  test("«Falta el cupo» on the phone opens the dialog and saves", async ({ page }) => {
    await page.goto("/es/planning/debts");
    await phoneCard(page, bareLimitName, bareLimitId).getByRole("button", { name: debts.cupoMissing, exact: true }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: debts.cupoTotalLabel }).fill(String(NEW_LIMIT));
    await dialog.getByRole("button", { name: debts.cupoSave, exact: true }).click();
    await expect(page.getByText(debts.cupoSaved, { exact: true })).toBeVisible();
    await expect.poll(async () => (await limitOf(bareLimitId)).limit).toBe(String(NEW_LIMIT * 100));
  });
});
