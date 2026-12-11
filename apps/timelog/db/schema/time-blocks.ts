import { sql } from "drizzle-orm";
import { check, date, index, integer, pgPolicy, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { timeSchema } from "./_schema";

// A block Nexus logged (RT-37): a meeting or a study session, by title alone, on the Bogotá day it started.
// `tracked_seconds` is the part the uploader already counted, so only the rest adds to the day.
export const timeBlocks = timeSchema.table(
  "time_blocks",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .default(sql`auth.uid()`)
      .references(() => authUsers.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    title: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    day: date().notNull(),
    seconds: integer().notNull(),
    trackedSeconds: integer().notNull().default(0),
    project: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("time_blocks_user_id_day_idx").on(t.userId, t.day),
    check("time_blocks_kind", sql`${t.kind} in ('meeting', 'study')`),
    check("time_blocks_title_length", sql`char_length(${t.title}) between 1 and 120`),
    check("time_blocks_seconds_range", sql`${t.seconds} between 1 and 86400`),
    check("time_blocks_tracked_range", sql`${t.trackedSeconds} between 0 and ${t.seconds}`),
    check("time_blocks_project_length", sql`char_length(${t.project}) between 1 and 120`),
    pgPolicy("time_blocks_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
    pgPolicy("time_blocks_insert_self", { for: "insert", to: authenticatedRole, withCheck: sql`${authUid} = ${t.userId}` }),
  ],
);
