import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

import messages from "../messages/es.json";

// docs/wordbook/DESIGN.md's grounds (lavender and forest green): light `#f7f4fc`, dark `#161513`.
const LIGHT_GROUND = "rgb(247, 244, 252)";
const DARK_GROUND = "rgb(22, 21, 19)";

async function ground(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rl-ground").trim());
}

async function groundColour(page: Page): Promise<string> {
  return page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.color = "var(--rl-ground)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
}

test("RNL-07: with no choice the app opens in the system's mode, and the control names it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/cuenta");
  expect(await groundColour(page)).toBe(DARK_GROUND);
  await expect(page.getByRole("radio", { name: messages.theme.dark })).toBeChecked();

  await page.emulateMedia({ colorScheme: "light" });
  expect(await groundColour(page)).toBe(LIGHT_GROUND);
  await expect(page.getByRole("radio", { name: messages.theme.light })).toBeChecked();
});

test("RNL-07: «Oscuro» chosen on a light system holds on this device across a reload, and «Claro» takes it back", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/cuenta");
  await page.getByRole("radio", { name: messages.theme.dark }).click();
  expect(await groundColour(page)).toBe(DARK_GROUND);

  await page.reload();
  // Applied before the first paint: the ground is dark the moment the document is read.
  expect(await ground(page)).toBe("#161513");
  await expect(page.getByRole("radio", { name: messages.theme.dark })).toBeChecked();

  await page.getByRole("radio", { name: messages.theme.light }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await groundColour(page)).toBe(LIGHT_GROUND);
});

test("RNL-07: at 1280px the control is an icon in the header that switches the mode, and /cuenta shows none of its own", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/cuenta");
  await expect(page.getByRole("radiogroup", { name: messages.theme.label })).toBeHidden();
  const nav = page.getByRole("navigation", { name: messages.nav.label });
  await nav.getByRole("button", { name: messages.theme.toDark }).click();
  expect(await groundColour(page)).toBe(DARK_GROUND);
  await nav.getByRole("button", { name: messages.theme.toLight }).click();
  expect(await groundColour(page)).toBe(LIGHT_GROUND);
});

test("RNL-07: tapping the mode already on screen keeps it, so the system switching later does not move it", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/cuenta");
  const dark = page.getByRole("radio", { name: messages.theme.dark });
  await expect(dark).toBeChecked();
  await dark.click();

  await page.emulateMedia({ colorScheme: "light" });
  expect(await groundColour(page)).toBe(DARK_GROUND);
});
