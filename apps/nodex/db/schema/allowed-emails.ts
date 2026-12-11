import { text, timestamp } from "drizzle-orm/pg-core";

import { nodex } from "./_schema";

// Who may sign in (RC-27): one list shared by every app of the monorepo, `access.allowed_emails`, which this view reads
// and writes through; an address added once opens all of them. Made by hand in the migration, so drizzle-kit leaves it.
export const allowedEmails = nodex
  .view("allowed_emails", {
    email: text().notNull(),
    addedAt: timestamp({ withTimezone: true }).notNull(),
  })
  .existing();
