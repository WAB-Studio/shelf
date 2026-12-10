"use server";

import { refresh } from "next/cache";

import { confirmSubscription, dismissSubscription, restoreSubscription } from "@/db/queries/subscriptions";
import { authActionClient } from "@/lib/safe-action";
import { subscriptionIdSchema } from "@/lib/validation/subscription";

/** «Confirmar»: the subscription becomes the rule that books it (RF-370). */
export const confirmSubscriptionAction = authActionClient
  .inputSchema(subscriptionIdSchema)
  .action(async ({ parsedInput: { id } }) => {
    const { recurringRuleId } = await confirmSubscription(id);

    refresh();
    return { recurringRuleId };
  });

/** «No es una suscripción»: never listed again to this person, until «Deshacer» (RF-370). */
export const dismissSubscriptionAction = authActionClient
  .inputSchema(subscriptionIdSchema)
  .action(async ({ parsedInput: { id } }) => {
    await dismissSubscription(id);

    refresh();
  });

export const restoreSubscriptionAction = authActionClient
  .inputSchema(subscriptionIdSchema)
  .action(async ({ parsedInput: { id } }) => {
    await restoreSubscription(id);

    refresh();
  });
