import { text, timestamp } from "drizzle-orm/pg-core";

import { finances } from "./_schema";

// Who may sign in (RF-145): one list shared by every app of the monorepo, `access.allowed_emails`, which this view reads
// and writes through; an address added once opens all of them. Made by hand in the migration, so drizzle-kit leaves it.
export const allowedEmails = finances
  .view("allowed_emails", {
    email: text().notNull(),
    addedAt: timestamp({ withTimezone: true }).notNull(),
  })
  .existing();

export type AllowedEmail = typeof allowedEmails.$inferSelect;
