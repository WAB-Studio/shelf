"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { openAccount } from "@/db/queries/ledger-write";
import { saveCardLimit, saveDebtTerms } from "@/db/queries/debt-write";
import { authActionClient } from "@/lib/safe-action";
import { openAccountSchema } from "@/lib/validation/account";
import { cardLimitSchema, cardTermsSchema } from "@/lib/validation/debt-terms";

// `replace` is the form editing terms a card already carries: it opened on them, so what it sends overwrites them.
const saveCardTermsInput = cardTermsSchema.and(z.object({ replace: z.boolean().optional() }));

/**
 * Opens a card with its cupo (RF-322): the account and its terms row land in one transaction; the write is
 * `openAccount`'s, shared with `/mcp`.
 */
export const createCardAction = authActionClient
  .inputSchema(openAccountSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      return await openAccount(parsedInput, ctx.user.id);
    } finally {
      refresh();
    }
  });

/** Writes a card's terms, the cupo required (RF-322); the write is `saveDebtTerms`'s, shared with `/mcp`. */
export const saveCardTermsAction = authActionClient
  .inputSchema(saveCardTermsInput)
  .action(async ({ parsedInput: { replace, ...terms } }) => {
    try {
      return await saveDebtTerms(terms, { replace });
    } finally {
      refresh();
    }
  });

/**
 * «Cambiar cupo» (RF-322): the cupo alone, refused as stale when it is no longer the one the form opened on;
 * the write is `saveCardLimit`'s, shared with `/mcp`.
 */
export const saveCardLimitAction = authActionClient
  .inputSchema(cardLimitSchema)
  .action(async ({ parsedInput }) => {
    try {
      return await saveCardLimit(parsedInput);
    } finally {
      refresh();
    }
  });
