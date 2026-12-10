/**
 * The deploy critic's findings that needed no decision: the screen that names its
 * period, the phone card that carries its own action, and the bank email that
 * says which way the money moves.
 */
import { randomUUID } from "node:crypto";

import { expect } from "@playwright/test";

import messages from "@/messages/es.json";
import { todayInBogota } from "@/lib/dates";

import { fixtureSql } from "../scripts/harness/fixtures";
import { asHarnessUser, readScope, test } from "./global-setup";

const scope = readScope();
const stamp = randomUUID().slice(0, 8);

test("Movimientos names the month its net is over", async ({ page }) => {
  await page.goto("/es/movements");
  await expect(page.getByText(/Neto de [a-záéíóú]+ de \d{4}/).locator("visible=true").first()).toBeVisible();

  await page.goto("/es/movements?from=2026-01-01&to=2026-01-31");
  await expect(page.getByText(/Neto del 1 ene al 31 ene/).locator("visible=true").first()).toBeVisible();
});

test.describe("an overdue payment on the phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });
  const id = randomUUID();

  test.beforeEach(async () => {
    const [y, m, d] = todayInBogota().split("-").map(Number);
    const due = new Date(Date.UTC(y, m - 1, d - 3)).toISOString().slice(0, 10);
    await asHarnessUser(async (tx) => {
      await tx`
        insert into planned_payments (id, owner_user_id, from_account_id, amount_cents,
          due_date, description, status, created_by)
        values (${id}, ${scope.userId}, ${scope.accountId}, 4200000, ${due},
          ${`Predial ${stamp}`}, 'pending', ${scope.userId})`;
    });
  });

  test.afterEach(async () => {
    await fixtureSql`delete from planned_payments where id = ${id}`;
  });

  test("says Venció and leads its menu with Pagar @mobile", async ({ page }) => {
    await page.goto("/es/planning/upcoming");
    // «Este mes pagas» above the list names the payment too, inside its own line: read the row's own name.
    await expect(page.getByText(`Predial ${stamp}`, { exact: true }).locator("visible=true")).toBeVisible();
    // The laptop table stays mounted behind the phone's list and also says «Venció»: read the one on show.
    await expect(page.getByText(messages.upcoming.late.payment, { exact: false }).locator("visible=true").first()).toBeVisible();
    await page
      .getByRole("button", { name: messages.common.actionsFor.replace("{name}", `Predial ${stamp}`), exact: true })
      .filter({ visible: true })
      .click();
    await expect(page.getByRole("menuitem").first()).toHaveText(messages.upcoming.act.pay);
  });
});
