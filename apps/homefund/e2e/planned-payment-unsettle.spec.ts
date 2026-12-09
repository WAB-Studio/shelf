/**
 * Deleting a movement that settled a planned payment (RF-161): the confirmation names
 * the payment and says it goes back to «Por pagar»; a movement that settled nothing
 * keeps the old sentence. Pending holds both buttons, a refusal leaves the dialog and
 * the payment alone, cancelling sends nothing, and confirming puts the payment back
 * among the ones still to pay.
 *
 * Written from the board `MovimientoEliminarSaldoPagoMovil` (docs/DESIGN.md), not from
 * the dialogs. The payment is settled through the app's own «Registrar pago» dialog, so
 * the link between payment and movement is the one the app writes.
 */
import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

import { todayInBogota } from "@/lib/dates";
import messages from "@/messages/es.json";

import { fixtureSql } from "../scripts/harness/fixtures";
import { pageOverflow, rightOverhang } from "./fit";
import { asHarnessUser, clearLedger, readScope, test } from "./global-setup";

const transactions = messages.transactions;
const upcoming = messages.upcoming;
const common = messages.common;
const scope = readScope();

const NAME = "Matrícula";
const NAMED_SENTENCE =
  "Este movimiento saldó «Matrícula». Al eliminarlo, el pago vuelve a «Por pagar».";
const PLAIN_SENTENCE = "Esta acción no se puede deshacer.";

let paymentId = "";

async function seedPayment(description: string | null): Promise<void> {
  paymentId = randomUUID();
  const today = todayInBogota();
  await asHarnessUser(async (tx) => {
    await tx`
      insert into planned_payments (
        id, owner_user_id, from_account_id, amount_cents, category_id, due_date, remind_on,
        description, created_by)
      values (${paymentId}, ${scope.userId}, ${scope.accountId}, 4300000, ${scope.categoryId},
        ${today}, ${today}, ${description}, ${scope.userId})`;
  });
}

// «Pagar» through the dialog, from the row's own button.
async function settleThroughApp(page: Page, label: string): Promise<string> {
  await page.goto("/es/planning/upcoming");
  const button = page
    .getByRole("row")
    .filter({ hasText: label })
    .getByRole("button", { name: upcoming.act.pay, exact: true });
  if ((await button.count()) > 0) await button.click();
  else {
    // The phone's rows lead their menu with the action.
    await page
      .getByRole("button", { name: common.actionsFor.replace("{name}", label), exact: true })
      .filter({ visible: true })
      .click();
    await page.getByRole("menuitem", { name: upcoming.act.pay, exact: true }).click();
  }
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: upcoming.act.pay, exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect
    .poll(async () => (await paymentRow()).settled_transaction_id)
    .not.toBeNull();
  return (await paymentRow()).settled_transaction_id as string;
}

async function paymentRow() {
  const [row] = await fixtureSql<{ status: string; settled_transaction_id: string | null }[]>`
    select status, settled_transaction_id from planned_payments where id = ${paymentId}`;
  return row;
}

test.beforeEach(async () => {
  await clearLedger();
  await fixtureSql`delete from planned_payments where owner_user_id = ${scope.userId}`;
  paymentId = "";
});

test.afterEach(async () => {
  await clearLedger();
  await fixtureSql`delete from planned_payments where owner_user_id = ${scope.userId}`;
});

const confirmDialog = (page: Page) => page.getByRole("alertdialog");
const confirmButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: transactions.delete, exact: true });

async function openDetailDelete(page: Page, movementId: string): Promise<Locator> {
  await page.goto(`/es/movements/${movementId}`);
  await page
    .getByRole("button", { name: transactions.delete, exact: true })
    .filter({ visible: true })
    .click();
  const dialog = confirmDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("the sentence in the confirmation", () => {
  test("phone detail names the payment @mobile", async ({ page }, testInfo) => {
    // Kills: the confirmation keeps the generic sentence, or drops the payment's name.
    test.skip(testInfo.project.name !== "mobile", "the phone detail is the 360 board");
    await seedPayment(NAME);
    const movementId = await settleThroughApp(page, NAME);

    const dialog = await openDetailDelete(page, movementId);

    await expect(dialog.getByText(NAMED_SENTENCE, { exact: true })).toBeVisible();
    await expect(dialog.getByText(PLAIN_SENTENCE)).toHaveCount(0);
  });
});

test.describe("confirming the delete of a settling movement", () => {

  test("done: the payment is under «Por pagar» again and Lo que viene offers it to pay", async ({
    page,
  }) => {
    // Kills: a delete that removes the movement and leaves the payment done, so nothing is owed any more.
    await seedPayment(NAME);
    const movementId = await settleThroughApp(page, NAME);

    const dialog = await openDetailDelete(page, movementId);
    await confirmButton(dialog).click();
    await expect(page).toHaveURL(/\/es\/movements$/);

    await expect
      .poll(async () => (await paymentRow()).status)
      .toBe("pending");
    expect((await paymentRow()).settled_transaction_id).toBeNull();

    await page.goto("/es");
    await expect(page.getByRole("heading", { name: "Por pagar", level: 2 })).toBeVisible();
    // The card's own row: «Este mes pagas» and «Viene» may name the same payment in their lines.
    const dueCard = page
      .getByRole("heading", { name: "Por pagar", level: 2 })
      .locator("xpath=ancestor::*[contains(@class, 'rt-Card')][1]");
    await expect(dueCard.getByRole("link").filter({ hasText: NAME })).toHaveCount(1);

    await page.goto("/es/planning/upcoming");
    await expect(
      page.getByRole("row").filter({ hasText: NAME }).getByRole("button", { name: upcoming.act.pay, exact: true }),
    ).toBeVisible();
  });
});

test.describe("an overdue payment on a narrow phone", () => {
  test("shows its whole amount and its menu inside the card @mobile", async ({ page }) => {
    // Kills: a row that refuses to wrap, so its longest word and its amount push the menu out of the card.
    const label = "Administración del edificio";
    await asHarnessUser(async (tx) => {
      await tx`
        insert into planned_payments (
          owner_user_id, from_account_id, amount_cents, category_id, due_date, description, created_by)
        values (${scope.userId}, ${scope.accountId}, 1234567890, ${scope.categoryId},
          ${todayInBogota()}::date - 3, ${label}, ${scope.userId})`;
    });
    await page.goto("/es/planning/upcoming");

    const menu = page
      .getByRole("button", { name: common.actionsFor.replace("{name}", label), exact: true })
      .filter({ visible: true });
    const card = page.locator(".rt-Card").filter({ visible: true }).filter({ has: menu });
    const amount = card.getByText(/12\.345\.678/);
    await expect(amount).toBeVisible();

    const overhangs = await Promise.all([amount, menu].map((inside) => rightOverhang(inside, card)));
    expect(Math.max(...overhangs)).toBeLessThanOrEqual(0);
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
  });
});
