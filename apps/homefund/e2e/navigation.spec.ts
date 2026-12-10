/**
 * The queue's two navigation surfaces and the dashboard badge that points at it
 * (plan modules 13 and 17). The sheet closing on a navigation and the badge
 * collapsing at zero are rendered states no headless check reaches.
 */
import { expect, type Page } from "@playwright/test";

import messages from "@/messages/es.json";

import {
  asHarnessUser,
  clearLedger,
  clearQueue,
  readScope,
  seedQueue,
  test,
} from "./global-setup";

const nav = messages.nav;

const scope = readScope();

const MERCHANT = "Comercio de la bandeja";

const pending = {
  merchant: MERCHANT,
  amountCents: 4500000,
  accountId: scope.accountId,
  categoryId: scope.categoryId,
  categorySource: "merchant" as const,
  trusted: true,
};

// The `one` branch of an ICU plural with `#` filled: the badge's caption at one
// waiting delivery, taken from the message the screen renders: the «Por arreglar» line for Bandeja,
// folded at the top of Reportes.
function atOne(message: string): string {
  return (/one \{([^}]*)\}/.exec(message)?.[1] ?? message).replace("#", "1");
}

const PENDING_BADGE = atOne(messages.dashboard.fixInbox);

test.describe("the desktop header", () => {
  test.skip(
    ({ viewport }) => viewport?.width !== 1280,
    "the header renders from sm up",
  );

  const pills = (page: Page) => page.getByRole("navigation", { name: nav.title });
  const header = (page: Page) => page.getByRole("banner");

  // Both were unreachable on a laptop before the desktop shell: neither had a link
  // anywhere outside the bottom bar, which never renders at this width.
  test("reaches movements and reports from another screen, and lights the one it lands on", async ({
    page,
  }) => {
    await page.goto("/es/planning");

    await expect(
      pills(page).getByRole("link", { name: nav.reports, exact: true }),
    ).toHaveAttribute("href", "/es/reports");

    const movements = pills(page).getByRole("link", { name: nav.movements, exact: true });
    await movements.click();
    await expect(page).toHaveURL("/es/movements");
    await expect(movements).toHaveAttribute("aria-current", "page");
  });

  // RF-356: Ajustes sits at the header's right and opens the sheet.
  test("opens the Ajustes sheet from the header, and marks it on a page «Más» does not name", async ({
    page,
  }) => {
    await page.goto("/es/settings/data");
    const settings = header(page).getByRole("button", { name: nav.settings, exact: true });
    await expect(settings).toHaveAttribute("aria-current", "page");

    await settings.click();
    const sheet = page.getByRole("dialog", { name: nav.settings });
    await expect(sheet).toBeVisible();
    // «Más» already lists Cuentas, Categorías and Etiquetas, so the sheet repeats none of them.
    await expect(sheet.getByRole("link", { name: nav.data, exact: true })).toBeVisible();
    await expect(sheet.getByRole("link", { name: nav.accounts, exact: true })).toHaveCount(0);
    await expect(sheet.locator('a[href="/es/settings/audit"]')).toHaveCount(0);
  });

  test("keeps Ajustes at the header's right, after Registrar", async ({ page }) => {
    await page.goto("/es");
    const record = await header(page).getByRole("button", { name: nav.record, exact: true }).boundingBox();
    const settings = await header(page).getByRole("button", { name: nav.settings, exact: true }).boundingBox();
    const pillsBox = await pills(page).boundingBox();
    expect(record && settings && pillsBox).toBeTruthy();
    expect(settings!.x).toBeGreaterThan(record!.x);
    expect(record!.x).toBeGreaterThanOrEqual(pillsBox!.x + pillsBox!.width);
  });

  test("sends the old /settings address to Cuentas, which «Más» reaches", async ({ page }) => {
    await page.goto("/es/settings");
    await expect(page).toHaveURL("/es/settings/accounts");

    await page.goto("/es");
    await pills(page).getByRole("button", { name: nav.more }).click();
    await page.getByRole("menuitem", { name: nav.accounts }).click();
    await expect(page).toHaveURL("/es/settings/accounts");
  });

  test("opens quick entry away from the dashboard", async ({ page }) => {
    await page.goto("/es/planning");
    await page.getByRole("button", { name: nav.record, exact: true }).click();

    await expect(page.getByRole("dialog")).toBeVisible();
  });
});

test.describe("the phone's navigation", () => {
  test.skip(
    ({ viewport }) => viewport?.width !== 360,
    "the bottom bar and its sheet render below md",
  );

  test("reaches the inbox from its tab, and Planeación's four and Reportes from the settings sheet @mobile", async ({
    page,
  }) => {
    await page.goto("/es");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: new RegExp(`^${nav.inbox}(,|$)`) })
      .click();
    await expect(page).toHaveURL("/es/inbox");

    await page.getByRole("button", { name: nav.settings, exact: true }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    // The sheet leads with Planeación's four screens and Reportes; no row leads to the hub.
    await expect(sheet.locator('a[href="/es/planning"]')).toHaveCount(0);
    await sheet.getByRole("link", { name: nav.budgets, exact: true }).click();
    await expect(page).toHaveURL("/es/planning/budgets");
    await expect(sheet).toBeHidden();

    await page.getByRole("button", { name: nav.settings, exact: true }).click();
    await page.getByRole("dialog").getByRole("link", { name: nav.reports, exact: true }).click();
    await expect(page).toHaveURL("/es/reports");
  });

  // RF-354: the count rides the Bandeja tab, hidden at zero, and Ajustes carries none.
  test("carries the inbox count on the Bandeja tab and not on Ajustes @mobile", async ({
    page,
  }) => {
    await seedQueue([pending]);
    await page.goto("/es");
    await expect(
      page.getByRole("navigation").getByRole("link", { name: new RegExp(`^${nav.inbox},`) }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: nav.settings, exact: true })).toBeVisible();
  });

  // RF-356: the sheet carries the sign-in limit, labelled.
  test("offers «Mantener la sesión abierta» in the settings sheet @mobile", async ({ page }) => {
    await page.goto("/es");
    await page.getByRole("button", { name: new RegExp(`^${nav.settings}(,|$)`) }).click();

    await expect(
      page.getByRole("dialog").getByRole("combobox", { name: messages.session.label }),
    ).toBeVisible();
  });

  test("keeps its three tabs, each at least 32 px on its shorter side @mobile", async ({
    page,
  }) => {
    await page.goto("/es");

    for (const label of [nav.home, nav.movements, nav.inbox]) {
      const tab = page
        .getByRole("navigation")
        .getByRole("link", { name: new RegExp(`^${label}(,|$)`) });
      await expect(tab).toBeVisible();

      const box = await tab.boundingBox();
      expect(box, `${label} has no box`).not.toBeNull();
      expect(Math.min(box!.width, box!.height), label).toBeGreaterThanOrEqual(32);
    }
  });
});

// Opens Reportes and unfolds «Por arreglar», where the Bandeja line lives.
async function openFixes(page: Page) {
  await page.goto("/es/reports");
  await page.getByRole("heading", { level: 2, name: /^Por arreglar · / }).click();
}

test.describe("Reportes' Bandeja line under «Por arreglar»", () => {
  test("carries the count and reaches the inbox in one tap", async ({ page }) => {
    await seedQueue([pending]);
    await openFixes(page);

    const badge = page.getByRole("link", { name: PENDING_BADGE, exact: true });
    await expect(badge).toBeVisible();

    await badge.click();
    await expect(page).toHaveURL("/es/inbox");
  });
});

// RF-201: the empty Bandeja names the four places things arrive from, each a link to its card.
test("the empty inbox links each source to its place in Ajustes", async ({ page }) => {
  await clearQueue();
  await page.goto("/es/inbox");

  const sources = messages.ingest.emptySource;
  for (const [key, anchor] of [
    ["android", "android"],
    ["iphone", "iphone"],
    ["gmail", "bank-emails"],
    ["claude", "claude"],
  ] as const) {
    await expect(
      page.getByRole("link", { name: sources[key].link, exact: true }).filter({ visible: true }),
    ).toHaveAttribute("href", `/es/settings/webhooks#${anchor}`);
  }
});

// RF-200: the «Por arreglar» badge, the header and the phone's bar count one sum.
test("a movement waiting for its counterparty counts in the «Por arreglar» badge", async ({ page }) => {
  await clearQueue();
  await asHarnessUser(async (tx) => {
    const [movement] = await tx<{ id: string }[]>`
      insert into transactions (from_account_id, amount_cents, occurred_at, description, awaiting_counterparty)
      values (${scope.accountId}, 1000000, (now() at time zone 'America/Bogota')::date, 'Por completar badge', true)
      returning id`;
    await tx`
      insert into transaction_splits (transaction_id, category_id, amount_cents)
      values (${movement.id}, ${scope.categoryId}, 1000000)`;
  });
  try {
    await openFixes(page);
    await expect(page.getByRole("link", { name: PENDING_BADGE, exact: true })).toBeVisible();
  } finally {
    await clearLedger();
  }
});
