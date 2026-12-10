import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { fingerprint } from "@/lib/key-format";
import type { ResolvedPerson } from "@/lib/keys";
import type { Upload } from "@/lib/upload";

// One statement (RNT-02): `timelog.replace_days` resolves the key and replaces each day whole.
// Null for a key that is unknown or revoked.
export async function replaceDays(key: string, upload: Upload): Promise<number | null> {
  const rows = await db.execute<{ written: number | null }>(
    sql`select timelog.replace_days(${fingerprint(key)}, ${upload.device}, ${JSON.stringify(upload.days)}::jsonb) as written`,
  );
  return rows[0]?.written ?? null;
}

// The same upload for a person a verified access token already named.
export async function replaceDaysFor(person: ResolvedPerson, upload: Upload): Promise<number> {
  const rows = await db.execute<{ written: number }>(
    sql`select timelog.replace_days_for(${person.id}, ${upload.device}, ${JSON.stringify(upload.days)}::jsonb) as written`,
  );
  return rows[0].written;
}
