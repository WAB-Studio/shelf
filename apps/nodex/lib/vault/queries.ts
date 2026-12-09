import "server-only";

import { sql } from "drizzle-orm";

import { withNodexDb } from "@/lib/session";

import type { VaultRecord } from "./crypto";

// RC-45: the person's vault record, or null before they make one. It holds a salt and a verifier, never a key.
export async function readVault(): Promise<VaultRecord | null> {
  const [row] = await withNodexDb((tx) =>
    tx.execute<{ kdf: string; iterations: number; salt: string; verifier: string; verifier_iv: string }>(sql`select kdf, iterations, salt, verifier, verifier_iv from nodex.vault`),
  );
  return row ? { kdf: row.kdf, iterations: row.iterations, salt: row.salt, verifier: row.verifier, verifierIv: row.verifier_iv } : null;
}

/** False when the person already has a vault: it is made once and never replaced. */
export async function createVaultRecord(record: VaultRecord): Promise<boolean> {
  const rows = await withNodexDb((tx) =>
    tx.execute(sql`
      insert into nodex.vault (owner_user_id, kdf, iterations, salt, verifier, verifier_iv)
      values (auth.uid(), ${record.kdf}, ${record.iterations}, ${record.salt}, ${record.verifier}, ${record.verifierIv})
      on conflict (owner_user_id) do nothing
      returning 1`),
  );
  return rows.length > 0;
}
