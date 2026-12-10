import "server-only";

import { sql } from "drizzle-orm";

import { patternKeySql } from "@/db/queries/learned-category";
import { openRecurringRuleInCents } from "@/db/queries/recurring-rule-write";
import { candidatesJson, patternsSql, windowOf, type Candidate } from "@/db/queries/spending-patterns";
import { withUserDb } from "@/db/session";
import { todayInBogota } from "@/lib/dates";
import { ActionError } from "@/lib/errors";
import { firstRunOf, readSubscription, type Subscription } from "@/lib/fund/subscription-rules";
import { readSubscriptionId, subscriptionId } from "@/lib/validation/subscription";

// Two years and the current month: a yearly charge shows twice.
const SUBSCRIPTION_MONTHS = 24;

export type SubscriptionRow = Omit<Candidate, "charges"> &
  Subscription & {
    id: string;
    // `confirmed` once an active rule of the same account books it (RF-29), made here or by hand.
    status: "detected" | "confirmed";
  };

type Dismissed = { accountId: string; currency: string; patternKey: string };
// A rule books in its account's one currency, so the account and the pattern key name its series.
type Ruled = { accountId: string; patternKey: string };

/**
 * The running subscriptions the person did not dismiss, soonest next charge first (RF-370): the candidates
 * `spending_patterns` reads, the person's dismissals and the active expense rules, in one round trip.
 */
export async function listSubscriptions(today: string = todayInBogota()): Promise<SubscriptionRow[]> {
  const w = windowOf(SUBSCRIPTION_MONTHS, today, 0);
  const [row] = await withUserDb((tx) =>
    tx.execute<{ candidates: Candidate[] | null; dismissed: Dismissed[] | null; ruled: Ruled[] | null }>(sql`
      ${patternsSql(w)}
      select ${candidatesJson()} as candidates,
        (select json_agg(json_build_object('accountId', d.account_id, 'currency', d.currency, 'patternKey', d.pattern_key))
          from dismissed_subscriptions d) as dismissed,
        (select json_agg(json_build_object('accountId', r.from_account_id, 'patternKey', ${patternKeySql(sql`r.description`)}))
          from recurring_rules r where r.is_active and r.from_account_id is not null) as ruled`),
  );
  const dismissed = row?.dismissed ?? [];
  const ruled = row?.ruled ?? [];
  return (row?.candidates ?? [])
    .flatMap(({ charges, ...candidate }): SubscriptionRow[] => {
      const found = readSubscription(charges, today);
      const same = (one: Ruled) => one.accountId === candidate.accountId && one.patternKey === candidate.patternKey;
      if (found === null || !found.active || dismissed.some((one) => same(one) && one.currency === candidate.currency)) return [];
      const status = ruled.some(same) ? "confirmed" : "detected";
      return [{ ...candidate, ...found, id: subscriptionId(candidate), status }];
    })
    .sort((a, b) => a.nextExpected.localeCompare(b.nextExpected) || a.name.localeCompare(b.name));
}

/** Turns a detected subscription into the rule that books it from its next charge on (RF-370, RF-29). */
export async function confirmSubscription(id: string, today: string = todayInBogota()): Promise<{ recurringRuleId: string }> {
  const found = (await listSubscriptions(today)).find((one) => one.id === id);
  if (found === undefined || found.status === "confirmed") throw new ActionError("errors.notFound");
  if (found.categoryId === null) throw new ActionError("subscriptions.errors.noCategory");
  const nextRunOn = firstRunOf(found.nextExpected, found.cadence, today);
  return openRecurringRuleInCents({
    fromAccountId: found.accountId,
    toAccountId: null,
    amountCents: found.lastCents,
    categoryId: found.categoryId,
    description: found.name,
    frequency: found.cadence,
    intervalN: 1,
    dayOfMonth: Number(nextRunOn.slice(8)),
    nextRunOn,
    endsOn: null,
  });
}

/** Hides a subscription from the person who says it is none; `restoreSubscription` undoes it (RF-370). */
export async function dismissSubscription(id: string): Promise<void> {
  const { accountId, currency, patternKey } = readSubscriptionId(id);
  await withUserDb((tx) =>
    tx.execute(sql`
      insert into dismissed_subscriptions (account_id, currency, pattern_key)
      values (${accountId}::uuid, ${currency}, ${patternKey})
      on conflict do nothing`),
  );
}

export async function restoreSubscription(id: string): Promise<void> {
  const { accountId, currency, patternKey } = readSubscriptionId(id);
  await withUserDb((tx) =>
    tx.execute(sql`
      delete from dismissed_subscriptions
      where account_id = ${accountId}::uuid and currency = ${currency} and pattern_key = ${patternKey}`),
  );
}
