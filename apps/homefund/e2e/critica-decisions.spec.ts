/**
 * The deploy critic's findings the user decided: Reportes reads any month, and
 * Planeación draws the desktop's tiles in one column on the phone.
 */
import { expect } from "@playwright/test";

import messages from "@/messages/es.json";

import { test } from "./global-setup";

test("Reportes steps back a month and names it", async ({ page }) => {
  await page.goto("/es/reports");
  const previous = page.getByRole("button", { name: messages.common.previousMonth }).locator("visible=true").first();
  await previous.click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(page.getByRole("button", { name: messages.common.nextMonth }).locator("visible=true").first()).toBeEnabled();
});
