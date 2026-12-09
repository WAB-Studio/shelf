import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";

import type { PendingRead } from "./alert";

// These run with no person's session: a key's read and the scheduled job reach the owner by id, through definer functions.

/**
 * RC-49: the reads of one owner that are due a mail, marked mailed in the same statement that returns them. Empty while
 * the last mail went out under 15 minutes ago.
 */
export async function takeAlerts(ownerId: string): Promise<PendingRead[]> {
  const rows = await db.execute<{ id: string; email: string; note: string; label: string; via: string; revealed_at: string }>(
    sql`select id, email, note, label, via, revealed_at from private.nodex_take_alerts(${ownerId})`,
  );
  return rows.map((row) => ({ id: row.id, email: row.email, note: row.note, label: row.label, via: row.via, at: new Date(row.revealed_at) }));
}

// RC-49: the owners with a read still waiting for its mail.
export async function ownersWithPendingAlerts(): Promise<string[]> {
  const rows = await db.execute<{ owner: string }>(sql`select private.nodex_alert_owners() as owner`);
  return rows.map((row) => row.owner);
}
