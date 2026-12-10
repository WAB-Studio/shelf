import { z } from "zod";

// A subscription's series: its account, its currency and its description's pattern key (RF-370).
export const subscriptionIdSchema = z.object({
  id: z.string().regex(/^[0-9a-f-]{36}:[A-Z]{3}:[a-z ]{1,200}$/, { error: "subscriptions.errors.invalid" }),
});

export type SubscriptionKey = { accountId: string; currency: string; patternKey: string };

export function subscriptionId({ accountId, currency, patternKey }: SubscriptionKey): string {
  return `${accountId}:${currency}:${patternKey}`;
}

export function readSubscriptionId(id: string): SubscriptionKey {
  const [accountId, currency, patternKey] = id.split(":");
  return { accountId, currency, patternKey };
}
