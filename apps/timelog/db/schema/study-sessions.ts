import { sql } from "drizzle-orm";
import { check, date, index, integer, pgPolicy, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

import { timeSchema } from "./_schema";

// A studyAid session on one Bogotá day from one device (RT-37): its id, its course, its first and last moment of that day
// and its seconds. A label over time `app_seconds` already holds, never added to it. Written only by
// `timelog.replace_days`; the person reads their own.
export const studySessions = timeSchema.table(
  "study_sessions",
  {
    userId: uuid()
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    device: text().notNull(),
    day: date().notNull(),
    session: text().notNull(),
    course: text().notNull(),
    firstAt: timestamp({ withTimezone: true }).notNull(),
    lastAt: timestamp({ withTimezone: true }).notNull(),
    seconds: integer().notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.device, t.day, t.session] }),
    index("study_sessions_user_id_day_idx").on(t.userId, t.day),
    check("study_sessions_seconds_range", sql`${t.seconds} between 1 and 86400`),
    check("study_sessions_device_length", sql`char_length(${t.device}) between 1 and 80`),
    check("study_sessions_session_length", sql`char_length(${t.session}) between 1 and 80`),
    check("study_sessions_course_length", sql`char_length(${t.course}) between 1 and 200`),
    pgPolicy("study_sessions_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
  ],
);
